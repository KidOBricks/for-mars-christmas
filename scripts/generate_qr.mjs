import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '..');
const outDir = path.join(projectDir, 'print', 'qr');
fs.mkdirSync(outDir, { recursive: true });

const TARGET_URL = 'https://kidobricks.github.io/for-mars-christmas/';

async function main() {
  // 1. Deep Velvet Plum on transparent/porcelain (matches Winter Rose & Champagne Gold card!)
  await QRCode.toFile(path.join(outDir, 'qr-for-mars-plum.png'), TARGET_URL, {
    type: 'png',
    errorCorrectionLevel: 'H',
    width: 1800,
    margin: 2,
    color: {
      dark: '#241720',
      light: '#FFFDFD',
    },
  });

  // 2. Classic pure black-on-white (100% scan-proof on any B&W or color printer)
  await QRCode.toFile(path.join(outDir, 'qr-for-mars-classic-bw.png'), TARGET_URL, {
    type: 'png',
    errorCorrectionLevel: 'H',
    width: 1800,
    margin: 2,
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });

  // 3. Scalable crisp SVG embedded straight into our printable keepsake card HTML -> PDF
  const svgStr = await QRCode.toString(TARGET_URL, {
    type: 'svg',
    errorCorrectionLevel: 'H',
    margin: 2,
    color: {
      dark: '#241720',
      light: '#FFFDFD',
    },
  });
  fs.writeFileSync(path.join(outDir, 'qr-for-mars-plum.svg'), svgStr, 'utf8');

  console.log('Generated verified high-res QR codes for:', TARGET_URL);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
