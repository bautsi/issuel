# Third-party notices

The [Issuel license](LICENSE) covers Issuel's own code. Bundled and adapted third-party code retains its applicable terms. The production web build includes this file and `THIRD_PARTY_DEPENDENCY_LICENSES.md`, generated from the packages Vite reports in the emitted JavaScript chunks.

| Distributed material       | License evidence                                                                                                                                                                                                                                                                                                                  |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser JavaScript         | The Vite dependency report lists bundled packages, including React, TanStack Query, Ark UI/Zag, Base UI, Radix, Tiptap, ProseMirror and the Markdown/highlighting dependencies. The report contains MIT, ISC, BSD-3-Clause and 0BSD licenses. Retain the copyright, license and disclaimer texts distributed with those packages. |
| Icons                      | The full `lucide-react` 1.84.0 package license in the dependency report includes the ISC terms and the MIT notice for Feather-derived icons.                                                                                                                                                                                      |
| Rich-text editor           | The bundled `@tiptap/*` packages are MIT-licensed version 3.32.0. The supplemental ProseMirror notice appears below.                                                                                                                                                                                                              |
| Production server packages | `hono` 4.13.13 (MIT, copyright 2021–present, Yusuke Wada and Hono contributors) and `@hono/node-server` 2.1.5 (MIT, copyright 2022–present, Yusuke Wada and Hono contributors). The runtime copies the complete installed package directories and their `LICENSE` files.                                                          |
| Other assets               | The CSS uses system fonts. The first-party Issuel mark and favicon are the same original SVG at `public/issuel.svg`, distributed under the project MIT license. GitHub avatars and issue Markdown images load from their sources at runtime.                                                                                      |

## UI source review

| Local files                                                                                                                                                                                                                                                                                                                                                                                    | Provenance and distribution                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui/accordion.tsx`, `ui/avatar.tsx`, `ui/badge.tsx`, `ui/button.tsx`, `ui/checkbox.tsx`, `ui/collapsible.tsx`, `ui/dialog.tsx`, `ui/dropdown-menu.tsx`, `ui/feedback-alert.tsx`, `ui/input.tsx`, `ui/notifications.tsx`, `ui/popover.tsx`, `ui/searchable-menu.tsx`, `ui/select.tsx`, `ui/skeleton.tsx`, `ui/switch.tsx`, `ui/table.tsx`, `ui/textarea.tsx`, `ui/toggle.tsx`, `ui/tooltip.tsx` | Adapted from [ReUI v1 registry sources](https://github.com/keenthemes/reui/tree/a98dda1432a74c2e3d6680887325f859eaa32cdf/registry/default/ui) under the MIT license. The wrappers use Issuel styling and the existing React, Base UI, Radix, Lucide and Class Variance Authority packages.                                                                                                                                                                       |
| `src/lib/utils.ts` and theme tokens in `src/index.css`                                                                                                                                                                                                                                                                                                                                         | Git history records the shadcn/ui foundation and local adaptations. The shadcn/ui MIT notice is retained.                                                                                                                                                                                                                                                                                                                                                        |
| `src/components/ui/spinner.tsx`                                                                                                                                                                                                                                                                                                                                                                | `0158d38` introduced a Lucide wrapper without recording its registry source. The distributed spinner is an original CSS ring using Issuel tokens.                                                                                                                                                                                                                                                                                                                |
| `src/components/ui/color-picker.tsx`, `src/components/create-label-dialog.tsx`                                                                                                                                                                                                                                                                                                                 | `0158d38` introduced the earlier wrapper without a registry revision. The distributed picker uses a project-specific composition of the [Ark UI Color Picker API](https://ark-ui.com/docs/components/color-picker). The label form uses the shared ReUI-derived dialog with Issuel validation, repository-scoped mutation and recovery logic. The [Ark UI MIT license](https://github.com/chakra-ui/ark/blob/main/LICENSE) is included in the dependency report. |

## shadcn/ui

Issuel contains adapted shadcn/ui primitives. See the [shadcn/ui license](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md).

MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## ReUI

Issuel adapts the ReUI v1 primitives listed above. See the [upstream MIT license](https://github.com/keenthemes/reui/blob/a98dda1432a74c2e3d6680887325f859eaa32cdf/LICENSE.md).

MIT License

Copyright (c) 2025 Keenthemes Inc

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## react-remove-scroll-bar 2.3.8

The installed package declares MIT and omits the license file. This text comes from the [author's source repository](https://github.com/theKashey/react-remove-scroll-bar/blob/7301c160fda44cb8cf2b9fdfde61efad35736196/LICENSE).

MIT License

Copyright (c) 2025 Anton Korzunov <thekashey@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Tailwind CSS 4.3.3

The production stylesheet includes Tailwind CSS output, including its theme and preflight. Vite's JavaScript dependency report omits this CSS-only input.

MIT License

Copyright (c) Tailwind Labs, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Vite 8.3.5

The bundle includes Vite's module-preload helper. The Vite core license follows.

MIT License

Copyright (c) 2019-present, VoidZero Inc. and Vite contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Rolldown 1.2.15

The build emits a Rolldown runtime chunk. These are the notices provided by its npm package.

MIT License

Copyright (c) 2024-present VoidZero Inc. & Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

end of terms and conditions

The licenses of externally maintained libraries from which parts of the Software is derived are listed [here](https://github.com/rolldown/rolldown/blob/main/THIRD-PARTY-LICENSE).

The MIT License (MIT)

Copyright (c) 2017 [these people](https://github.com/rollup/rollup/graphs/contributors)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

---

MIT License

Copyright (c) 2020 Evan Wallace

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## tslib 2.8.1

Vite captures the main license. The npm package also includes this `CopyrightNotice.txt`.

```text
/******************************************************************************
Copyright (c) Microsoft Corporation.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
***************************************************************************** */
```

## Tiptap ProseMirror wrapper 3.32.0

This supplemental notice is from `@tiptap/pm/THIRD_PARTY_LICENSES.md`. The dependency report carries the individual ProseMirror package licenses present in the JavaScript bundle.

### Third-party licenses

This package re-exports packages from the [ProseMirror](https://prosemirror.net) project.

ProseMirror is licensed under the MIT License.

Copyright (C) Marijn Haverbeke <marijn@haverbeke.berlin> and others

The following ProseMirror packages are re-exported by this package:

- prosemirror-changeset
- prosemirror-commands
- prosemirror-dropcursor
- prosemirror-gapcursor
- prosemirror-history
- prosemirror-inputrules
- prosemirror-keymap
- prosemirror-model
- prosemirror-schema-list
- prosemirror-state
- prosemirror-tables
- prosemirror-transform
- prosemirror-view

---

#### [MIT License (ProseMirror)](https://code.haverbeke.berlin/prosemirror/prosemirror/src/branch/main/LICENSE)

Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## Windows installer

Electron's `LICENSE.electron.txt` and `LICENSES.chromium.html` accompany the executable. The `resources/notices` directory includes the Issuel license, the browser dependency report, this notice, the license for the embedded Node.js version, and the electron-builder and NSIS toolset notices. Hono and `@hono/node-server` retain their package licenses inside `resources/app.asar`. SQLite is provided by embedded Node through `node:sqlite`. No separate SQLite add-on is shipped.

The builder uses [electron-builder 26.18.0](https://github.com/electron-userland/electron-builder/releases/tag/electron-builder%4026.18.0) and the [NSIS 1.2.1 toolset based on NSIS 3.12](https://github.com/electron-userland/electron-builder-binaries/releases/tag/nsis%401.2.1). The [NSIS license](https://nsis.sourceforge.io/License) describes the zlib/libpng, bzip2 and CPL terms. The [pinned toolset recipe](https://github.com/electron-userland/electron-builder-binaries/blob/nsis%401.2.1/packages/nsis/assets/nsis-windows.sh) records the archives used for the Windows stubs and plugins.

The installer and uninstaller embed the StdUtils 1.14 plug-in by LoRd_MuldeR. Its LGPL 2.1 license text and the author's clarification ship under `resources/notices/nsis/stdutils`. The matching source is published in the [StdUtils 1.14 source tree](https://github.com/lordmulder/stdutils/tree/1.14).

The NSIS installer contains the standard `System.dll` and `nsExec.dll` plug-ins and `nsis7z.dll` 19.00. See the [Nsis7z archive and terms](https://nsis.sourceforge.io/Nsis7z_plug-in).

It also embeds `SpiderBanner.dll` and `WinShell.dll` from the archives recorded in the pinned toolset recipe.

- `SpiderBanner.dll` is by JasonFriday13. The [NSIS wiki entry](https://nsis.sourceforge.io/SpiderBanner_plug-in) describes it as usable in any installer.
- `WinShell.dll` is by Anders. The [NSIS wiki entry](https://nsis.sourceforge.io/WinShell_plug-in) lists version 20121005 as freeware.

The original downloads carry no separate license terms for either plug-in. The [electron-builder toolset maintainer's clarification](https://github.com/electron-userland/electron-builder-binaries/issues/248#issuecomment-6484391358) identifies the zlib/libpng terms as covering the NSIS plug-in API header `api.h`. Those terms are included in the NSIS license files under `resources/notices/nsis`.

## Docker runtime

The [Node Docker Official Image Dockerfile](https://github.com/nodejs/docker-node/blob/main/24/bookworm-slim/Dockerfile) installs Node.js and npm over Debian Bookworm slim and includes Yarn Classic. Issuel preserves the base image's files in its runtime stage.

| Component                            | Notice in the final container                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js and its bundled dependencies | `/usr/local/LICENSE` from the Node.js binary archive                                                                                                                                                                         |
| npm                                  | `/usr/local/lib/node_modules/npm/LICENSE` and the installed npm tree                                                                                                                                                         |
| Yarn Classic                         | `/opt/yarn-v$YARN_VERSION/LICENSE` and the installed Yarn tree                                                                                                                                                               |
| Debian packages                      | `/usr/share/doc/<package>/copyright` and `/usr/share/common-licenses`. The [Debian slim include rules](https://github.com/debuerreotype/debuerreotype/blob/master/scripts/.slimify-includes) retain package copyright files. |
| Docker image support files           | The Docker Node project notice below.                                                                                                                                                                                        |

For public redistribution, record the exact base and final image digests for the platform and review the installed binary and source package versions. Preserve the image notices and make the exact corresponding source available where required by each applicable license, including the relevant Debian GPL/LGPL packages. Verify the source delivery method before publishing the image. See the [Debian redistribution guidance](https://www.debian.org/CD/vendors/legal) and [Debian package copyright policy](https://www.debian.org/doc/debian-policy/ch-archive#copyright-considerations).

### Docker Node image support files

The MIT License (MIT)

Copyright (c) 2015 Joyent, Inc.
Copyright (c) 2015 Node.js contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
