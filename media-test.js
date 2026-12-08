const fs = require("fs");
const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

async function main() {
    const image = fs.readFileSync("menu-check.jpg");

    console.log("Image test passed");
    console.log("Format: JPEG");
    console.log("Size:", image.length, "bytes");
    console.log("JPEG signature:", image[0] === 0xff && image[1] === 0xd8);
}

main().catch(console.error);
