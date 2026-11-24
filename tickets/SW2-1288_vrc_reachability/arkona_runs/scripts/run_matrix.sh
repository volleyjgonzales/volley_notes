#!/bin/bash
D=~/volley/artifacts/sw2_arkona_matrix
for r in 10 05 00; do bash $D/run_one.sh 203_arkona_court_full_trays_ratio${r}_start_in_auto.yaml $D/fill_ratio$r; sleep 30; done
