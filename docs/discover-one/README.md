# Discover ONE

Release Studio's two creation modes and one place to manage a release:

- **Express Studio**: upload a Discover package (`.discover.json`), preview it,
  publish it.
- **Creative Studio**: the existing six-stage editor.
- **Publishing**, shared by both: "Introduce your new release.", with
  **Publish release only** or **Publish & announce**.
- **A page per release**: the announcement, insights, revisions, backup and the
  public page.
- **Prepare with AI**: instructions and a kit for an outside assistant. No AI
  service is called.

| Document | For |
| --- | --- |
| [OWNER_GUIDE.md](OWNER_GUIDE.md) | Using both modes, publishing, managing, recovering |
| [PACKAGE_SPECIFICATION.md](PACKAGE_SPECIFICATION.md) | The package format, its limits and this build's allowlists |
| [AI_PREPARATION_GUIDE.md](AI_PREPARATION_GUIDE.md) | Preparing a package with an outside assistant |
| [FINAL_REPORT.md](FINAL_REPORT.md) | What changed, what ran, security, performance, limitations |
| [examples/the-next-evolution.discover.json](examples/the-next-evolution.discover.json) | A valid package for #112 to #114 |
| [evidence/](evidence/) | Screenshots, axe results and the run record |

## Where the code is

| Part | Files |
| --- | --- |
| Package format and limits | `src/lib/discover/package-format.ts` |
| Reading and checking a package (server) | `src/lib/discover/package.ts` |
| Improvements a package describes | `src/lib/discover/definitions.ts`, `validate.ts`, `catalog.ts`, `snapshot.ts`, `view.ts` |
| The AI kit | `src/lib/discover/package-kit.ts` |
| The example | `src/lib/discover/packages/the-next-evolution.discover.json` |
| Publish & announce, the announcement routes | `src/lib/release-studio/announcement.ts`, `admin-routes.ts` |
| The announcement's words and looks | `src/lib/popups/templates.ts` |
| UI | `src/components/admin/releases/{new-release,package-upload,express,manage,publish-panel,invitation-editor,announcement-manager,release-records,prepare-ai,release-workspace,workspace-shared,one-ui}.tsx` |
| Pages | `src/app/(product)/(admin)/admin/releases/{new,prepare,[id]}/page.tsx` |
| How it works steps (students) | `src/components/discover/chapter.tsx`, `discover.module.css` |

## Tests

```
npm test                                   # includes discover-package (12) and discover-one-api (7)
npm run test:e2e:discover-one              # builds live against the mock; scenarios A to H
npm run test:e2e:discover-one -- --evidence
```
