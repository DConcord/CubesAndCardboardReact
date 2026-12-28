# CLAUDE.md

## Branches

- **Never push directly to the main branch** (currently named `master`; the same rule applies if it is renamed `main`). This includes small fixes, docs and merges made locally.
- Changes reach it only through a pull request from `dev`.
- **Never leave finished work only on `dev`.** Once it is final and tested, always suggest a pull request from `dev` to the main branch, even for changes that need no deploy, such as tests and docs. The user reviews and merges it.
