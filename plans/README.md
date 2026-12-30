# Floor plans

Every `.txt` file in this folder appears under **Load a plan** in Exam check-in. The file name, without `.txt`, is the name in the list.

**This folder is public.** Don't write anything private into a plan.

## Add, change or remove a plan
1. Add, edit, rename or delete a `.txt` file here, with a text editor or on github.com. `index.json` updates itself, so leave it alone.
2. Commit and push. After about a minute, reload the page **Prepare exam**. The app needs no new version number.

You can also type the plan in the app and click **Save plan as text file**, then move the downloaded file here.

## What is in a file
```
# Lecture hall with 20 seats. The projector blocks B1.
A oo_oo
B xo_oo

C oo_oo
D ss_oo
```
- One line for each row, front row first: the name of the row, a space, then its places.
- `o` seat, `s` spare seat, `x` seat that stays empty, `_` aisle. An empty line leaves a gap.
- Lines that start with `#` are notes. The app ignores them.
- Save as plain text in UTF-8. In TextEdit, choose Format > Make Plain Text first.
