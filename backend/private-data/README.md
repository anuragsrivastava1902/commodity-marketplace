# private-data

Source files that contain **personal data** (for example names and mobile numbers of people).
**Nothing in this folder is saved in Git** except this README (see `.gitignore`).

- `ayodhya-panchayats.pdf`: the list of gram panchayats of Ayodhya district from the Panchayati Raj
  Department, Uttar Pradesh (printed 21 December 2026). It is read **once** by
  `npm run convert:ayodhya`, which keeps only the block and gram panchayat **names** and writes
  `prisma/seed-data/locations.json`. The personal columns are never copied.

If you do not have the PDF, you do not need it. The JSON file is already in Git.
