# PRA invoice — selected-file safety

A selected local invoice document is not uploaded or linked merely by choosing it. Previously a user could select a document, then save or leave the invoice form while the selected file was silently discarded because that selection was not part of the parent dirty state.

This incremental PRA-only change:

- treats an unuploaded selected invoice file as unsaved form state for existing wizard navigation guards;
- blocks invoice save and Save and add another until the selected file is either uploaded successfully or explicitly cleared using the new Clear selected file button;
- preserves the selection after upload failure; successful upload clears the selection and retains the existing draft evidence link, which is saved with the invoice;
- asks before discarding a selected file on form cancellation or switching invoice and warns if deleting the invoice currently being edited would discard the selection;
- gives a fresh document panel to the next invoice after Save and add another, without deleting any uploaded evidence.

No schema, migration, upload route, extraction consent, tax rule, withholding data or FBR/SRB code changes. A selected file remains on the user's own computer; clearing selection does not delete it. An uploaded evidence file remains in the PRA draft if the invoice form is later discarded.

Synthetic tests: document selection/clear and upload failure/success; real parent and document components rendered together with mocked actions; pending-file dirty signalling, failed upload, cancel and switch prompts, save blocking, evidence link and new-invoice reset; existing PRA jsdom/UI tests, TypeScript/lint and selected FBR/SRB rule/return regressions passed. No production DB or real browser/portal test was performed for this patch. Browser-history multi-entry traversal limitation is not addressed.

Local QA: use a synthetic PDF. Select it in a PRA sales invoice; without uploading, try saving and then Cancel (decline discard). Then either clear the selection and save without a document, or upload it and save the invoice with its evidence link. Never upload a real client file merely for this test.
