# How the truck sounds are cut

`build.py` cuts the recordings listed in `spec.py` into `assets/audio` and writes `js/audio/banks.js`. `form.py` says which cut is used for what, `credits.py` writes the credits. It needs Python 3 with numpy and scipy, and ffmpeg.

The source recordings are not in the repository. Download them from the pages named in `assets/audio/CREDITS.md` into `tools/audio/src/`, each named by its Freesound number, such as `165168.mp3` (BigSoundBank: `b1491.flac`).

To replace a sound with a better recording, put the file into `src/`, change its line in `spec.py` and run `python3 build.py summit/load_1600`.
