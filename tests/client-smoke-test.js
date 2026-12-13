const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const villa = fs.readFileSync(path.join(root, 'public/villa.js'), 'utf8');
const ship = fs.readFileSync(path.join(root, 'public/spaceship.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public/style.css'), 'utf8');
const checks = {
  spaceshipModeInMenu: html.includes('data-mode="spaceship"'),
  spaceshipModeInLobbySelector: html.includes('value="spaceship"'),
  firstPersonCanvas: html.includes('id="spaceshipCanvas"') === false && app.includes('id="spaceshipCanvas"'),
  firstPersonThreeScene: ship.includes("PerspectiveCamera") && ship.includes('requestPointerLock'),
  touchControls: app.includes('data-ship-move') && ship.includes('shipMobileInteract'),
  serverCheckedPuzzleSubmission: app.includes("emitAck('spaceship:solve'") && ship.includes("pwm:spaceship-mount"),
  mysteryDeductionGuide: app.includes('matches BOTH clues') && app.includes('Publish my official statement'),
  pianoGardenAquarium: ['piano','garden','aquarium'].every(id => villa.includes(`id:'${id}'`)),
  gateAnimation: villa.includes('beginVillaDoorSequence') && app.includes('beginVillaDoorSequence'),
  responsiveEscapeStyles: css.includes('.spaceship-mobile-controls') && css.includes('@media(max-width:700px)'),
  proStudioIncluded: fs.existsSync(path.join(root, 'public/prostudio.html')),
  fairyAssetIncluded: fs.existsSync(path.join(root, 'public/assets/fairy-menu.gif'))
};
for (const [name, passed] of Object.entries(checks)) if (!passed) throw new Error(`Client check failed: ${name}`);
console.log(JSON.stringify(checks));
