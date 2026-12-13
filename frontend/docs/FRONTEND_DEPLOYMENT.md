# Frontend deployment transfer

GitHub Actions builds the Next.js application, syncs the build to the selected Quizard frontend directory, installs production dependencies there, and restarts the matching service.

The CI workflow and tracked deployment scripts use `rsync --whole-file --delete-delay --delay-updates`. Full file transfers avoid delta basis lookups against existing `.next` artifacts on the VPS. Delayed updates and deletion prevent partially transferred files from replacing or removing destination files before the full transfer completes. Keep these flags in sync if a deployment command is changed.

Branch deployments remain mapped by `.github/workflows/deploy.yml`: `tamaldfg` targets staging and `main` targets live. Manual workflow dispatch selects its target explicitly.
