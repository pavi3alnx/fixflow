# Synthetic held-out evaluation

This is an executed evaluation of AI-authored synthetic descriptions, not real campus accuracy. The held-out set was not used to tune the model or rewrite the data after evaluation.

Dataset: 175 rows / 168 incident groups, 25 rows per category. Training: 133 rows; held-out: 42 rows (6 independent incidents per category). Seed: 13013. Three-fold stratified group cross-validation on training data selected C=1.0 from the predeclared [1, 4] grid (macro F1 0.4504). No class weighting or probability calibration. TF-IDF was fitted inside each training fold.

Accuracy: **54.7619%**; majority-class baseline: **14.2857%**. Macro precision: **53.4014%**; macro recall: **54.7619%**; macro F1: **52.8837%**. Weighted values equal macro values because test support is balanced.

| Category | Precision | Recall | F1 | Test count |
| --- | ---: | ---: | ---: | ---: |
| ELECTRICAL | 0.0000 | 0.0000 | 0.0000 | 6 |
| PLUMBING | 0.6667 | 0.6667 | 0.6667 | 6 |
| HVAC | 0.5000 | 0.8333 | 0.6250 | 6 |
| FURNITURE | 0.5714 | 0.6667 | 0.6154 | 6 |
| NETWORK | 0.7500 | 0.5000 | 0.6000 | 6 |
| CLEANING | 1.0000 | 0.8333 | 0.9091 | 6 |
| OTHER | 0.2500 | 0.3333 | 0.2857 | 6 |

## Confusion matrix

Rows are true labels; columns are predicted labels in the same order.

| True / Predicted | ELECTRICAL | PLUMBING | HVAC | FURNITURE | NETWORK | CLEANING | OTHER |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ELECTRICAL | 0 | 1 | 2 | 1 | 0 | 0 | 2 |
| PLUMBING | 0 | 4 | 0 | 0 | 1 | 0 | 1 |
| HVAC | 1 | 0 | 5 | 0 | 0 | 0 | 0 |
| FURNITURE | 0 | 0 | 0 | 4 | 0 | 0 | 2 |
| NETWORK | 1 | 0 | 1 | 0 | 3 | 0 | 1 |
| CLEANING | 0 | 0 | 0 | 1 | 0 | 5 | 0 |
| OTHER | 0 | 1 | 2 | 1 | 0 | 0 | 2 |

Electrical recall is zero on this small held-out set. Electrical incidents were confused with plumbing, ventilation, furniture and miscellaneous work. OTHER is broad and heterogeneous and was often confused with HVAC/furniture. Cleaning is relatively distinctive in this authored vocabulary. These weaknesses are retained openly; selected illustrative API examples do not repair them or establish general accuracy.

The model is an advisory prototype. The 0.30 display threshold is a explicit display heuristic for a seven-class uncalibrated classifier, not a measured correctness guarantee; below it the backend returns LOW_CONFIDENCE without an apply target. The initial 0.45 policy exceeded every training example's maximum probability and made the apply flow unusable, so the threshold was lowered using training-side confidence inspection only. Held-out labels/metrics were not used for this policy decision. A 30% model estimate must never be interpreted as production validation. Real deployment needs independent, representative, consented evaluation, error analysis and training-only calibration/policy selection.

Exact split IDs, dataset fingerprint, dependency versions, all metrics and error IDs are in results.json. Reproduce with `python -m app.training.train`; results may differ by tiny floating-point tolerances across platforms. Training fingerprints use canonical UTF-8 text with normalized line endings.
