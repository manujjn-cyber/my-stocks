# Updates of the My Stocks app

The EXE and the APK read `version.json` here. If its number is higher than their own, they bring in the files of that version, check each one against its SHA-256 and start with them.

To publish a version: copy the newest numbered folder to the next number, change the files, raise the number in its `version.js`, then write the new number and the SHA-256 of every file into `version.json`.

`google.js`, `keep.js`, `xlsx.js` and `lib/` are built into the EXE and APK and are not part of an update. A change to those, or to the programs themselves, needs a new EXE and APK: raise `level` and set `app` to the place where they can be downloaded.
