# Data Science recommendation example

The project owner approved the lessons, question keys, topic mappings, and expected cases on 2026-12-08. [Issue #17](https://github.com/noelorph/eCSkwela/issues/17) contains the approved goal, spec, and implementation plan. The reviewed content is in [example.ts](example.ts), reviewed file SHA-256 `bde3196f7fb89a5dcadf7b5fe729db7f56066be1478f751788e482525155ed0a`. The lesson ID assembly was refactored after review without changing the reviewed materials. The runnable fixture SHA-256 is `ccca80cc08e6d6c205f7fd2e1aa65e35d3c7de2f6426bf9b24e2bc11de17ed86`. Independent faculty review is tracked under OI-031.

All three students request Data Science. Reviewers should accept equivalent wording and check the recommended starting course, prerequisite order, and evidence cited. These are case-specific expectations.

| Case | Diagnostic answers in question order | Required course sequence | Explanation |
| --- | --- | --- | --- |
| Weak record iteration | False, True, False | Foundations, then Exploratory Data Analysis | The student answered 0 of 3 iteration questions correctly. Foundations practises that skill. The catalogue prerequisite sets the course order. |
| Unknown mean calculation | True, False, True | Foundations, then Exploratory Data Analysis | The student answered 3 of 3 iteration questions correctly. Readiness for means is unknown because the diagnostic omitted that topic. The catalogue prerequisite sets the course order. |
| Verified completion | True, False, True | Exploratory Data Analysis | The verified Foundations completion satisfies the prerequisite. Foundations is acceptable as optional refresher practice. |

## Hosted publication and replay

The approved sample was published and verified on 2026-12-08. The [issue evidence](https://github.com/noelorph/eCSkwela/issues/17#issuecomment-7506628890) records the published version IDs, student attempt and completion references, diagnostic restoration, and passing verification commands.

For fresh enrolments, use the current catalogue versions listed in the [course title correction](https://github.com/noelorph/eCSkwela/issues/17#issuecomment-7508146763). The original attempt and completion records retain the versions on which they were earned.

The [publication check](../../../integration/data-science-example.test.ts) requires the guarded `eCSkwela-test` environment and the SHA-256 of the approved content in `ECSKWELA_DATA_SCIENCE_APPROVED_SHA256`. Run it serially while the shared diagnostic slot is available. It uses professor and student workflows and checks the restored diagnostic overview. On success it retains the published versions and case records and prints their identifiers and the source evidence. Changes to the reviewed fixture require approval of the revised content.

To replay, use the published versions from the recorded run. Create three fresh approved test students. Coordinate the controlled diagnostic start window with the test operator, record the prior setting, enable the exact sample diagnostic version, and check `student_diagnostic_overview`. Submit the three answer sets shown above. For the verified completion case, enrol in Foundations, confirm both lessons, and submit True, False, True, True for the required assessment. This gives 3 of 4 with immediate feedback and records completion. Restore the diagnostic setting and verify the overview after the run. Use the resulting diagnostic and completion records with the same Data Science goal for #19 and #21.
