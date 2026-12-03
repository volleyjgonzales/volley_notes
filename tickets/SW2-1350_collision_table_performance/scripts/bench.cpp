// Throwaway benchmark for the collision table study. Lives outside the repo.
#include <malloc.h>

#include <chrono>
#include <cstdio>
#include <fstream>
#include <random>
#include <string>
#include <vector>

#include <nlohmann/json.hpp>

#include "common_ros/collision_geometry.hpp"
#include "common_ros/garage_graph.hpp"
#include "common_ros/layout.hpp"
#include "common_ros/pose_graph.hpp"

using namespace volley;
using Clock = std::chrono::steady_clock;
using Pose = CollisionTable::Pose;
using Edge = CollisionTable::Edge;

static double Since(Clock::time_point t) { return std::chrono::duration<double>(Clock::now() - t).count(); }
static double RssMb() {
  std::ifstream f("/proc/self/status");
  std::string line;
  while(std::getline(f, line)) {
    if(line.rfind("VmRSS:", 0) == 0) {
      return std::stod(line.substr(6)) / 1024.0;
    }
  }
  return 0;
}
static double HeapMb() { return static_cast<double>(mallinfo2().uordblks) / 1e6; }

struct Loc {
  bool is_edge = false;
  Pose pose;
  Edge edge;
  int floor_a = 0, floor_b = 0;
  bool vrc = false;
  bool bay = false;
};

struct Bits {
  size_t n = 0;
  std::vector<uint64_t> w;
  void Init(size_t n_) {
    n = n_;
    w.assign((n * n + 63) / 64, 0);
  }
  void Set(size_t a, size_t b) { w[(a * n + b) >> 6] |= 1ull << ((a * n + b) & 63); }
  bool Get(size_t a, size_t b) const { return (w[(a * n + b) >> 6] >> ((a * n + b) & 63)) & 1u; }
};

int main(int argc, char** argv) {
  const std::string layout_path = argv[1];
  const bool exhaustive = argc > 2 && std::string(argv[2]).find('x') != std::string::npos;
  const bool full_geom = argc > 2 && std::string(argv[2]).find('g') != std::string::npos;
  auto logger = rclcpp::get_logger("bench");

  auto t = Clock::now();
  LayoutSPtr layout = std::make_shared<Layout>(layout_path);
  PoseGraph pg(layout);
  GarageGraph gg(pg);
  std::printf("layout %s graph_build_s %.3f\n", layout->GetName().c_str(), Since(t));

  const auto cache = CollisionTable::GetCacheFilePath(layout->GetName(), layout->GetMD5Sum());
  const bool cached = std::filesystem::exists(cache);
  if(cached) {
    t = Clock::now();
    std::ifstream f(cache, std::ios::binary);
    std::string s((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
    const double read_s = Since(t);
    t = Clock::now();
    auto j = nlohmann::json::parse(s);
    std::printf("cache_file_MB %.1f read_s %.3f json_parse_only_s %.3f\n", static_cast<double>(s.size()) / 1e6,
        read_s, Since(t));
  }
  malloc_trim(0);
  const double rss0 = RssMb(), heap0 = HeapMb();
  t = Clock::now();
  CollisionTable table(gg, logger);
  const double ctor_s = Since(t);
  const double rss_peak = RssMb();
  malloc_trim(0);
  std::printf("table_ctor_s %.3f (%s) rss_before_MB %.0f rss_after_ctor_MB %.0f rss_after_trim_MB %.0f "
              "table_live_heap_MB %.0f\n",
      ctor_s, cached ? "loaded from cache" : "generated and saved", rss0, rss_peak, RssMb(), HeapMb() - heap0);

  // Locations
  std::vector<Loc> locs;
  const auto node_info = [&](uint32_t id) { return layout->GetNodeById(id).value(); };
  for(auto [it, end] = gg.GetVertices(); it != end; ++it) {
    Loc l;
    l.pose = gg.GetPoseFromVertex(*it).value();
    const auto n = node_info(l.pose.node_id);
    l.floor_a = l.floor_b = n.floor;
    l.vrc = layout->GetVrcForNodeId(n.id).has_value();
    l.bay = n.type == GarageNodeMsg::TYPE_BAY;
    locs.push_back(l);
  }
  const size_t n_poses = locs.size();
  for(auto [it, end] = gg.GetEdges(); it != end; ++it) {
    Loc l;
    l.is_edge = true;
    l.edge = {gg.GetPoseFromVertex(it->m_source).value(), gg.GetPoseFromVertex(it->m_target).value()};
    const auto a = node_info(l.edge[0].node_id), b = node_info(l.edge[1].node_id);
    l.floor_a = a.floor;
    l.floor_b = b.floor;
    l.vrc = layout->GetVrcForNodeId(a.id).has_value() || layout->GetVrcForNodeId(b.id).has_value();
    locs.push_back(l);
  }
  const size_t n_locs = locs.size();
  const auto entities = table.BuildEntityTable(gg);
  const size_t n_res = entities.size();
  const size_t n_cells = n_res * n_locs;
  std::printf("poses %zu edges %zu resources %zu cells %zu\n", n_poses, n_locs - n_poses, n_res, n_cells);

  // Enumerate the whole table through the public enumeration query.
  Bits truth;
  truth.Init(n_cells);
  std::unordered_map<Pose, uint32_t> pose_index;
  std::unordered_map<Edge, uint32_t> edge_index;
  for(size_t i = 0; i < n_locs; i++) {
    if(locs[i].is_edge) {
      edge_index[locs[i].edge] = static_cast<uint32_t>(i);
    }
    else {
      pose_index[locs[i].pose] = static_cast<uint32_t>(i);
    }
  }
  std::vector<std::pair<uint32_t, uint32_t>> hits;
  // key_present[cell][queried_res] bit0: pose set exists, bit1: edge set exists
  std::vector<uint8_t> key_present(n_cells * n_res, 0);
  size_t enum_calls = 0, enum_entries = 0;
  t = Clock::now();
  for(size_t fr = 0; fr < n_res; fr++) {
    for(size_t i = 0; i < n_locs; i++) {
      for(size_t qr = 0; qr < n_res; qr++) {
        const auto [poses, edges] = locs[i].is_edge ? table.Query(fr, qr, locs[i].edge) :
                                                      table.Query(fr, qr, locs[i].pose);
        enum_calls++;
        enum_entries += poses.size() + edges.size();
        const size_t a = fr * n_locs + i;
        key_present[a * n_res + qr] = static_cast<uint8_t>((poses.empty() ? 0 : 1) | (edges.empty() ? 0 : 2));
        for(const auto& p : poses) {
          const size_t b = qr * n_locs + pose_index.at(p);
          truth.Set(a, b);
          hits.emplace_back(a, b);
        }
        for(const auto& e : edges) {
          const size_t b = qr * n_locs + edge_index.at(e);
          truth.Set(a, b);
          hits.emplace_back(a, b);
        }
      }
    }
  }
  const double enum_s = Since(t);
  std::printf("enumeration: calls %zu entries %zu total_s %.3f (includes filling my bitset) \n", enum_calls,
      enum_entries, enum_s);
  // Enumeration query alone
  {
    t = Clock::now();
    size_t sink = 0, calls = 0, nonempty_calls = 0;
    for(size_t fr = 0; fr < n_res; fr++) {
      for(size_t i = 0; i < n_locs; i++) {
        for(size_t qr = 0; qr < n_res; qr++) {
          const auto [poses, edges] = locs[i].is_edge ? table.Query(fr, qr, locs[i].edge) :
                                                        table.Query(fr, qr, locs[i].pose);
          sink += poses.size() + edges.size();
          calls++;
          nonempty_calls += (poses.size() + edges.size()) > 0;
        }
      }
    }
    const double s = Since(t);
    std::printf("enumeration_query: %.0f ns/call over all %zu calls (%zu non-empty), %.1f ns/entry\n",
        s / static_cast<double>(calls) * 1e9, calls, nonempty_calls, s / static_cast<double>(sink) * 1e9);
  }

  // Symmetry of the stored relation
  {
    size_t asym = 0;
    for(const auto& [a, b] : hits) {
      asym += !truth.Get(b, a);
    }
    std::printf("stored relation: entries %zu asymmetric %zu\n", hits.size(), asym);
  }

  // Pair queries through the table
  std::mt19937_64 rng(42);
  const auto pair_query = [&](size_t a, size_t b) {
    const size_t ra = a / n_locs, rb = b / n_locs;
    const Loc& la = locs[a % n_locs];
    const Loc& lb = locs[b % n_locs];
    if(!la.is_edge && !lb.is_edge) {
      return table.Query(ra, rb, la.pose, lb.pose);
    }
    if(!la.is_edge) {
      return table.Query(ra, rb, la.pose, lb.edge);
    }
    if(!lb.is_edge) {
      return table.Query(ra, rb, la.edge, lb.pose);
    }
    return table.Query(ra, rb, la.edge, lb.edge);
  };
  const size_t k_samples = 400000;
  std::vector<std::pair<uint32_t, uint32_t>> hit_s, miss_s, throw_s;
  for(size_t i = 0; i < k_samples && !hits.empty(); i++) {
    hit_s.push_back(hits[rng() % hits.size()]);
  }
  while(miss_s.size() < k_samples || throw_s.size() < k_samples / 8) {
    const auto a = static_cast<uint32_t>(rng() % n_cells), b = static_cast<uint32_t>(rng() % n_cells);
    if(truth.Get(a, b)) {
      continue;
    }
    const uint8_t present = key_present[a * n_res + b / n_locs];
    const bool has_key = locs[b % n_locs].is_edge ? (present & 2) : (present & 1);
    if(has_key && miss_s.size() < k_samples) {
      miss_s.emplace_back(a, b);
    }
    else if(!has_key && throw_s.size() < k_samples / 8) {
      throw_s.emplace_back(a, b);
    }
  }
  const auto time_pairs = [&](const char* name, const auto& samples, const auto& fn) {
    const auto t0 = Clock::now();
    size_t trues = 0;
    for(const auto& [a, b] : samples) {
      trues += fn(a, b);
    }
    const double s = Since(t0);
    std::printf("%-46s %9.1f ns/query (n=%zu, true=%zu)\n", name, s / static_cast<double>(samples.size()) * 1e9,
        samples.size(), trues);
  };
  time_pairs("table.Query pair, hit", hit_s, pair_query);
  time_pairs("table.Query pair, miss (key present)", miss_s, pair_query);
  time_pairs("table.Query pair, miss (no key, throws)", throw_s, pair_query);
  for(int kind = 0; kind < 4; kind++) {
    std::vector<std::pair<uint32_t, uint32_t>> sub;
    for(const auto& [a, b] : hit_s) {
      if((locs[a % n_locs].is_edge ? 2 : 0) + (locs[b % n_locs].is_edge ? 1 : 0) == kind) {
        sub.emplace_back(a, b);
      }
    }
    const char* names[] = {"  hit pose-pose", "  hit pose-edge", "  hit edge-pose", "  hit edge-edge"};
    if(!sub.empty()) {
      time_pairs(names[kind], sub, pair_query);
    }
  }

  // Same nested hash maps as the table, queried by reference (no set copy, no exceptions).
  {
    CollisionTable::PosePoseMap pp;
    CollisionTable::PoseEdgeMap pe;
    CollisionTable::EdgePoseMap ep;
    CollisionTable::EdgeEdgeMap ee;
    for(const auto& [a, b] : hits) {
      const size_t ra = a / n_locs, rb = b / n_locs;
      const Loc& la = locs[a % n_locs];
      const Loc& lb = locs[b % n_locs];
      if(!la.is_edge && !lb.is_edge) pp[ra][la.pose][rb].insert(lb.pose);
      else if(!la.is_edge) pe[ra][la.pose][rb].insert(lb.edge);
      else if(!lb.is_edge) ep[ra][la.edge][rb].insert(lb.pose);
      else ee[ra][la.edge][rb].insert(lb.edge);
    }
    const auto find3 = [](const auto& map, size_t ra, const auto& loc, size_t rb, const auto& q) {
      const auto i = map.find(ra);
      if(i == map.end()) return false;
      const auto j = i->second.find(loc);
      if(j == i->second.end()) return false;
      const auto k = j->second.find(rb);
      return k != j->second.end() && k->second.contains(q);
    };
    const auto no_copy = [&](size_t a, size_t b) {
      const size_t ra = a / n_locs, rb = b / n_locs;
      const Loc& la = locs[a % n_locs];
      const Loc& lb = locs[b % n_locs];
      if(!la.is_edge && !lb.is_edge) return find3(pp, ra, la.pose, rb, lb.pose);
      if(!la.is_edge) return find3(pe, ra, la.pose, rb, lb.edge);
      if(!lb.is_edge) return find3(ep, ra, la.edge, rb, lb.pose);
      return find3(ee, ra, la.edge, rb, lb.edge);
    };
    time_pairs("same hash maps, by reference, hit", hit_s, no_copy);
    time_pairs("same hash maps, by reference, miss", miss_s, no_copy);
    time_pairs("same hash maps, by reference, miss (no key)", throw_s, no_copy);
  }
  // Alternative 1: dense bitset by cell index (already built)
  std::printf("bitset matrix: %.1f MB\n", static_cast<double>(truth.w.size()) * 8 / 1e6);
  time_pairs("bitset lookup by index, hit", hit_s, [&](size_t a, size_t b) { return truth.Get(a, b); });
  time_pairs("bitset lookup by index, miss", miss_s, [&](size_t a, size_t b) { return truth.Get(a, b); });
  const auto via_maps = [&](size_t a, size_t b) {
    const Loc& la = locs[a % n_locs];
    const Loc& lb = locs[b % n_locs];
    const size_t ia = la.is_edge ? edge_index.find(la.edge)->second : pose_index.find(la.pose)->second;
    const size_t ib = lb.is_edge ? edge_index.find(lb.edge)->second : pose_index.find(lb.pose)->second;
    return truth.Get(a / n_locs * n_locs + ia, b / n_locs * n_locs + ib);
  };
  time_pairs("bitset + pose/edge hash->index, hit", hit_s, via_maps);
  time_pairs("bitset + pose/edge hash->index, miss", miss_s, via_maps);

  // Alternative 2: CSR (sorted uint16 location lists per (cell, queried resource))
  std::vector<uint32_t> offsets(n_cells * n_res + 1, 0);
  std::vector<uint16_t> entries;
  {
    const auto t0 = Clock::now();
    entries.reserve(hits.size());
    for(size_t a = 0; a < n_cells; a++) {
      for(size_t qr = 0; qr < n_res; qr++) {
        offsets[a * n_res + qr] = static_cast<uint32_t>(entries.size());
        for(size_t i = 0; i < n_locs; i++) {
          if(truth.Get(a, qr * n_locs + i)) {
            entries.push_back(static_cast<uint16_t>(i));
          }
        }
      }
    }
    offsets.back() = static_cast<uint32_t>(entries.size());
    std::printf("CSR: %.1f MB (entries %.1f MB + offsets %.1f MB), built from bitset in %.2f s\n",
        static_cast<double>(entries.size() * 2 + offsets.size() * 4) / 1e6,
        static_cast<double>(entries.size()) * 2 / 1e6, static_cast<double>(offsets.size()) * 4 / 1e6, Since(t0));
  }
  const auto csr = [&](size_t a, size_t b) {
    const size_t k = a * n_res + b / n_locs;
    return std::binary_search(entries.begin() + offsets[k], entries.begin() + offsets[k + 1],
        static_cast<uint16_t>(b % n_locs));
  };
  time_pairs("CSR binary search by index, hit", hit_s, csr);
  time_pairs("CSR binary search by index, miss", miss_s, csr);
  {
    const auto t0 = Clock::now();
    size_t sink = 0;
    for(size_t k = 0; k < n_cells * n_res; k++) {
      for(uint32_t o = offsets[k]; o < offsets[k + 1]; o++) {
        sink += entries[o];
      }
    }
    const double s = Since(t0);
    std::printf("CSR enumeration: %.1f ns/call, %.2f ns/entry (sink %zu)\n",
        s / static_cast<double>(n_cells * n_res) * 1e9, s / static_cast<double>(entries.size()) * 1e9, sink);
  }
  // Distinct lists (deduplication potential)
  {
    std::unordered_set<std::string> distinct;
    size_t distinct_bytes = 0;
    for(size_t k = 0; k < n_cells * n_res; k++) {
      std::string key(reinterpret_cast<const char*>(entries.data() + offsets[k]),
          (offsets[k + 1] - offsets[k]) * 2);
      if(distinct.insert(key).second) {
        distinct_bytes += key.size();
      }
    }
    std::printf("CSR dedup: %zu lists, %zu distinct, distinct payload %.1f MB\n", n_cells * n_res,
        distinct.size(), static_cast<double>(distinct_bytes) / 1e6);
  }
  // Binary file round trip
  {
    const std::string path = "/tmp/ctstudy/" + layout->GetName() + ".csr.bin";
    auto t0 = Clock::now();
    {
      std::ofstream f(path, std::ios::binary);
      f.write(reinterpret_cast<const char*>(offsets.data()), static_cast<std::streamsize>(offsets.size() * 4));
      f.write(reinterpret_cast<const char*>(entries.data()), static_cast<std::streamsize>(entries.size() * 2));
    }
    const double w = Since(t0);
    t0 = Clock::now();
    std::vector<uint32_t> o2(offsets.size());
    std::vector<uint16_t> e2(entries.size());
    {
      std::ifstream f(path, std::ios::binary);
      f.read(reinterpret_cast<char*>(o2.data()), static_cast<std::streamsize>(o2.size() * 4));
      f.read(reinterpret_cast<char*>(e2.data()), static_cast<std::streamsize>(e2.size() * 2));
    }
    std::printf("CSR binary file: %.1f MB write_s %.3f read_s %.3f equal %d\n",
        static_cast<double>(std::filesystem::file_size(path)) / 1e6, w, Since(t0), o2 == offsets && e2 == entries);
    std::filesystem::remove(path);
  }

  // On the fly, naive: exactly the calls the generator makes, per query.
  const auto valid = [&](size_t cell) {
    const size_t r = cell / n_locs;
    const Loc& l = locs[cell % n_locs];
    return r != 0 || (!l.is_edge && l.bay);
  };
  const auto floors_ok = [&](const Loc& a, const Loc& b) {
    const bool both_vrc = a.vrc && b.vrc;
    if(!a.is_edge && !b.is_edge) {
      return a.floor_a == b.floor_a || both_vrc;
    }
    if(a.is_edge && b.is_edge) {
      return !((a.floor_a != b.floor_a) && (a.floor_a != b.floor_b) && (a.floor_b != b.floor_a) &&
                 (a.floor_b != b.floor_b) && !both_vrc);
    }
    const Loc& p = a.is_edge ? b : a;
    const Loc& e = a.is_edge ? a : b;
    return !((e.floor_a != p.floor_a) && (e.floor_b != p.floor_a) && !both_vrc);
  };
  const auto circle_of = [&](size_t cell) {
    const Loc& l = locs[cell % n_locs];
    const auto& ent = *entities[cell / n_locs];
    return l.is_edge ? ent.CircleAtEdge(l.edge[0], l.edge[1]) : ent.CircleAtPose(l.pose);
  };
  const auto poly_of = [&](size_t cell) -> ComparableGeometry {
    const Loc& l = locs[cell % n_locs];
    const auto& ent = *entities[cell / n_locs];
    if(l.is_edge) {
      return ent.PolyAtEdge(l.edge[0], l.edge[1]);
    }
    return ent.PolyAtPose(l.pose);
  };
  // One directed geometric test, as the generator does it.
  const auto geom_naive = [&](size_t a, size_t b) {
    if(!floors_ok(locs[a % n_locs], locs[b % n_locs])) {
      return false;
    }
    if(!circle_of(a).CircleIntersects(circle_of(b))) {
      return false;
    }
    return poly_of(a).Intersects(poly_of(b));
  };
  const auto defined = [&](size_t a, size_t b) {
    if(!valid(a) || !valid(b)) {
      return false;
    }
    return !(a / n_locs == 0 && b / n_locs == 0);
  };
  const auto swapped = [&](size_t a, size_t b) {
    // resource of a at location of b, and the reverse
    return std::pair<size_t, size_t> {a / n_locs * n_locs + b % n_locs, b / n_locs * n_locs + a % n_locs};
  };
  const auto onfly_naive = [&](size_t a, size_t b) {
    if(!defined(a, b)) {
      return false;
    }
    if(geom_naive(a, b)) {
      return true;
    }
    if(locs[a % n_locs].is_edge && locs[b % n_locs].is_edge) {
      const auto [a2, b2] = swapped(a, b);  // the table's edge-edge entries also hold the swapped assignment
      return geom_naive(a2, b2);
    }
    return false;
  };
  {
    std::vector<std::pair<uint32_t, uint32_t>> hs(hit_s.begin(), hit_s.begin() + std::min<size_t>(20000, hit_s.size()));
    std::vector<std::pair<uint32_t, uint32_t>> ms(miss_s.begin(), miss_s.begin() + 20000);
    time_pairs("on the fly, naive (generator calls), hit", hs, onfly_naive);
    time_pairs("on the fly, naive (generator calls), miss", ms, onfly_naive);
  }

  // On the fly with per-cell geometry precomputed once.
  auto t0 = Clock::now();
  std::vector<Circle> circles;
  std::vector<ComparableGeometry> polys;
  circles.reserve(n_cells);
  polys.reserve(n_cells);
  for(size_t c = 0; c < n_cells; c++) {
    if(valid(c)) {
      circles.push_back(circle_of(c));
      polys.push_back(poly_of(c));
    }
    else {
      circles.emplace_back(0, 0, 0);
      polys.emplace_back(Polygon {});
    }
  }
  std::printf("per-cell geometry (circle + polygon for %zu cells) precomputed in %.3f s\n", n_cells, Since(t0));
  size_t poly_tests = 0;
  const auto geom_pre = [&](size_t a, size_t b) {
    if(!floors_ok(locs[a % n_locs], locs[b % n_locs]) || !circles[a].CircleIntersects(circles[b])) {
      return false;
    }
    poly_tests++;
    return polys[a].Intersects(polys[b]);
  };
  const auto onfly_pre = [&](size_t a, size_t b) {
    if(!defined(a, b)) {
      return false;
    }
    if(geom_pre(a, b)) {
      return true;
    }
    if(locs[a % n_locs].is_edge && locs[b % n_locs].is_edge) {
      const auto [a2, b2] = swapped(a, b);
      return geom_pre(a2, b2);
    }
    return false;
  };
  time_pairs("on the fly, cached geometry, hit", hit_s, onfly_pre);
  time_pairs("on the fly, cached geometry, miss", miss_s, onfly_pre);
  {
    // sample correctness
    size_t bad = 0;
    for(const auto& [a, b] : hit_s) {
      bad += !onfly_pre(a, b);
    }
    for(const auto& [a, b] : miss_s) {
      bad += onfly_pre(a, b);
    }
    for(const auto& [a, b] : throw_s) {
      bad += onfly_pre(a, b);
    }
    std::printf("on the fly vs table on samples: mismatches %zu of %zu\n", bad,
        hit_s.size() + miss_s.size() + throw_s.size());
  }

  if(exhaustive) {
    poly_tests = 0;
    t0 = Clock::now();
    size_t mismatch_table_only = 0, mismatch_fly_only = 0, swap_only = 0, total_true = 0;
    for(size_t a = 0; a < n_cells; a++) {
      for(size_t b = 0; b < n_cells; b++) {
        const bool fly = onfly_pre(a, b);
        const bool tab = truth.Get(a, b);
        total_true += fly;
        mismatch_table_only += tab && !fly;
        mismatch_fly_only += fly && !tab;
        if(fly && locs[a % n_locs].is_edge && locs[b % n_locs].is_edge && !geom_pre(a, b)) {
          swap_only++;
        }
      }
    }
    std::printf("EXHAUSTIVE over %zu ordered cell pairs in %.1f s: on-the-fly true %zu, table-only %zu, "
                "fly-only %zu, polygon tests %zu; edge-edge entries present only through the swapped "
                "assignment %zu\n",
        n_cells * n_cells, Since(t0), total_true, mismatch_table_only, mismatch_fly_only, poly_tests, swap_only);
  }
  if(full_geom) {
    // How many pairs intersect as polygons but are rejected by the circle prefilter?
    t0 = Clock::now();
    size_t rejected_but_intersecting = 0, tested = 0;
    for(size_t a = 0; a < n_cells; a++) {
      for(size_t b = 0; b < n_cells; b++) {
        if(!defined(a, b) || !floors_ok(locs[a % n_locs], locs[b % n_locs]) ||
            circles[a].CircleIntersects(circles[b])) {
          continue;
        }
        // only near misses of the circle test are worth a polygon test
        const double d = std::hypot(circles[a].x - circles[b].x, circles[a].y - circles[b].y);
        if(d > (circles[a].radius + circles[b].radius) * 1.25) {
          continue;
        }
        tested++;
        rejected_but_intersecting += polys[a].Intersects(polys[b]);
      }
    }
    std::printf("circle prefilter: %zu near-miss pairs polygon-tested in %.1f s, %zu intersect although the "
                "circles do not\n",
        tested, Since(t0), rejected_but_intersecting);
  }
  return 0;
}
