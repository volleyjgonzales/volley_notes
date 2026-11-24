/** The study documents, in tab order. `file` is relative to site/. */
export interface Part {
  title: string;
  /** id of the first <h2> in the part; the part runs until the next part */
  first: string;
  /** filled in at build time, e.g. "6–13" */
  range?: string;
}

export type DocNum = '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09' | '10' | '11' | '12';

/** The tab groups, in order; the tab bar shows the group label before its first tab. */
export const GROUPS = ['Start here', 'Concepts and data', 'The pipeline', 'Working on the code', 'Change and background'] as const;
export type DocGroup = (typeof GROUPS)[number];

export interface DocConfig {
  key: string;
  num: DocNum;
  group: DocGroup;
  file: string;
  /** id prefix for new headings in this tab (moved sections keep the ids they have) */
  prefix: string;
  tab: string;
  summary: string;
  parts?: Part[];
}

export const DOCS: DocConfig[] = [
  {
    key: 'overview',
    num: '01',
    group: 'Start here',
    file: 'src/content/01-overview.html',
    prefix: 'ov',
    tab: 'Overview',
    summary: 'What the scheduler does, the five stages in one picture, the node and its interfaces, one job followed end to end, the package map, the glossary, known limitations and a reading guide by goal.',
  },
  {
    key: 'garage-model',
    num: '02',
    group: 'Concepts and data',
    file: 'src/content/02-garage-model.html',
    prefix: 'gm',
    tab: 'Garage model',
    summary: 'The physical garage and its frames, nodes, poses and vertices, the four garage-model classes, DiscreteGarageState, and VRCs end to end.',
  },
  {
    key: 'layout-file',
    num: '03',
    group: 'Concepts and data',
    file: 'src/content/03-layout-file.html',
    prefix: 'ly',
    tab: 'Layout file',
    summary: 'The site layout YAML key by key: what each key means, who reads it, what the parser checks, and known issues.',
  },
  {
    key: 'plan-call',
    num: '04',
    group: 'Concepts and data',
    file: 'src/content/04-plan-call.html',
    prefix: 'pc',
    tab: 'Plan call and data',
    summary: 'The data of one Plan() call: the Plan service and its messages, who owns what, Plan() step by step, reservations, how a failure travels back, events, the event DAG and PlanContext.',
  },
  {
    key: 'task-planning',
    num: '05',
    group: 'The pipeline',
    file: 'src/content/05-task-planning.html',
    prefix: 'tp',
    tab: 'Task planning',
    summary: 'Stages 1–3: job expansion, tray assignment and AGV assignment build the event DAG; the checks before motion planning; bays, VECS and VRC access order.',
  },
  {
    key: 'motion-planning',
    num: '06',
    group: 'The pipeline',
    file: 'src/content/06-motion-planning.html',
    prefix: 'mp',
    tab: 'Motion planning',
    summary: 'Stage 4: the event trajectory planner and the safe-interval AGV planner turn the event DAG into timed, collision-free motions; the cost model, the static searches and the failure reasons.',
  },
  {
    key: 'action-graph',
    num: '07',
    group: 'The pipeline',
    file: 'src/content/07-action-graph.html',
    prefix: 'ag',
    tab: 'Action graph',
    summary: 'Stage 5: why a timed plan is not enough, how the action DAG is built from the planned motions, VRC commands and their order, and what is sent to Dispatch.',
  },
  {
    key: 'dispatch',
    num: '08',
    group: 'The pipeline',
    file: 'src/content/08-dispatch.html',
    prefix: 'ds',
    tab: 'Dispatch',
    summary: 'The central package from the scheduler\'s side: how Dispatch queues jobs, calls the scheduler, checks the response, executes the schedule and keeps VRCs safe.',
  },
  {
    key: 'build-test-debug',
    num: '09',
    group: 'Working on the code',
    file: 'src/content/09-build-test-debug.html',
    prefix: 'dv',
    tab: 'Build, test and debug',
    summary: 'Build the planner packages, run the tests and the scenario-file tests, debug a surprising plan, and find your way through the source.',
  },
  {
    key: 'simulation',
    num: '10',
    group: 'Working on the code',
    file: 'src/content/10-simulation.html',
    prefix: 'sm',
    tab: 'Simulation',
    summary: 'What runs in a simulation, the layouts it covers, scenario files and recipes, the system tests, and checking a scheduler change in simulation.',
  },
  {
    key: 'refactor',
    num: '11',
    group: 'Change and background',
    file: 'src/content/11-refactor.html',
    prefix: 'pr',
    tab: 'Refactor',
    summary: 'The scheduler core refactor: the problem, what has landed, what is in progress and proposed, the invariants, and open decisions.',
  },
  {
    key: 'theory',
    num: '12',
    group: 'Change and background',
    file: 'src/content/12-theory.html',
    prefix: 'th',
    tab: 'Theory and design notes',
    summary: 'Optional reading: graphs and partial orders, action dependency graphs from first principles, multi-agent path finding versus what the scheduler solves, an evaluation of the event-graph strategy, and design notes.',
  },
];

/** Old tab keys (before the twelve-tab layout) -> the tab that now holds most of their content.
 *  The page redirects a URL hash #doc-<old key> to #doc-<new key>. */
export const DOC_ALIASES: Record<string, string> = {
  background: 'overview',
  proposal: 'refactor',
  verification: 'build-test-debug',
};

export const docByNum = (num: string) => DOCS.find((d) => d.num === num);
