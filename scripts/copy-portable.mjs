// Copies the single-file build into the website build so it can be downloaded.
import { copyFileSync, mkdirSync, rmSync } from 'node:fs'

mkdirSync('dist/download', { recursive: true })
copyFileSync('dist-portable/index.html', 'dist/download/riddle-waddle.html')
rmSync('dist-portable', { recursive: true, force: true })
console.log('Portable build copied to dist/download/riddle-waddle.html')
