// The opening of ENTROPY. A FIRST visit to the site starts with the Prologue (scene 01, then scene 02 after
// "Enter"), ending with "Enter Clockspire". It is remembered as seen the moment it starts (also when skipped),
// so reloads, the ENTROPY plaque and the browser's Back button open this home page instead of replaying it.
// "Replay the Prologue" on this page plays it again on purpose. Automated browsers are never sent into it.
const SEEN = 'entropy.prologue';
const seen = (() => {
  try {
    return localStorage.getItem(SEEN) === 'seen';
  } catch {
    return true; // no storage: never trap the visitor in a loop
  }
})();

const PROLOGUE_URL = `/story/index.html?present&${new URLSearchParams({
  scene: 's01', until: 's03', pauseafter: 's01', return: '/clockspire/', returnlabel: 'Enter the Clockspire Sanctum', skip: '/',
})}`;

if (!navigator.webdriver && !seen) {
  try {
    localStorage.setItem(SEEN, 'seen');
  } catch {
    /* storage off */
  }
  // assign (not replace): Back from the film comes here, to the home page, not out of the site
  location.assign(PROLOGUE_URL);
}
