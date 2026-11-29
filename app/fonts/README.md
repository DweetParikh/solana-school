# Font files

The site needs these six files in this folder, exactly as supplied. Without them, `pnpm dev`
and `pnpm build` fail.

- `ABCDiatype-Regular.otf`, `ABCDiatype-Medium.otf`, `ABCDiatype-Bold.otf`
- `ABCDiatypeSemi-Mono-Regular.otf`, `ABCDiatypeSemi-Mono-Medium.otf`,
  `ABCDiatypeSemi-Mono-Bold.otf`

ABC Diatype is a commercial typeface by [Dinamo](https://abcdinamo.com). The licence text
inside the files forbids modifying or redistributing them, and storing them on publicly
available servers. So `.gitignore` keeps them out of the repository. Before committing
them or putting the site online, check that the school's Dinamo licence covers it
(including use as a web font).
