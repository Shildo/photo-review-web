# Photo Review Web

A static web app for finding exact photo copies and visually similar images. The analysis runs in each visitor's browser; the site serves only HTML, CSS, and JavaScript. Photo files are not uploaded to Vercel.

## Deploy with GitHub and Vercel

1. Push this project to a GitHub repository.
2. In Vercel, choose Add New → Project and import the repository.
3. Select Other as the framework preset. Leave the build command empty and serve the project root.
4. Deploy. New commits pushed to the production branch trigger a new deployment.

## Use the app

1. Open the HTTPS site.
2. Select a folder or choose image files manually.
3. Choose a similarity sensitivity and select Analyze images.
4. Compare candidate pairs. You can stop an active scan, record keep/discard decisions, mark candidates by folder, and export a decisions CSV.
5. Import the CSV later after selecting the same folder again.

The app reads one file at a time. SHA-256 is used for exact copies with matching file sizes; a 64-bit difference hash finds visual candidates. Processing time depends on the computer and browser. The Stop analysis button cancels between files and during candidate comparison; it waits for the current browser file operation to finish.

## Compatibility

Visual matching uses createImageBitmap and Canvas. HEIC decoding depends on browser support; files the browser cannot decode are listed in an unreadable-files CSV. Similarity sensitivity ranges from 3 to 7 bits out of 64.

The app never deletes or modifies originals. The repository contains no photos, scan results, or credentials.

## Files

- index.html, styles.css, app.js: static web app.
- vercel.json: minimal Vercel configuration.
