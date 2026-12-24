'use strict';
// Shared between the Node server (authoritative scoring) and phone animation.
(function (root, factory) {
  const math = factory();
  if (typeof module === 'object' && module.exports) module.exports = math;
  else root.ArcadeMath = math;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const TOWER_WIDTH = 0.36;
  const TOWER_TRAVEL = 1 - TOWER_WIDTH;

  // Accelerate continuously with each completed floor; cap for playability.
  function towerSpeed(level) {
    return 0.00056 * (1 + Math.min(Math.max(0, level), 35) * 0.095);
  }

  function towerPosition(elapsed, level) {
    const travel = ((elapsed * towerSpeed(level) + level * 0.29) % (TOWER_TRAVEL * 2) + TOWER_TRAVEL * 2) % (TOWER_TRAVEL * 2);
    return travel > TOWER_TRAVEL ? 2 * TOWER_TRAVEL - travel : travel;
  }

  // A continuous 10-floor tower earns much more than two 5-floor towers.
  function towerPoints(level) {
    return 8 + 3 * level * level;
  }
  return { TOWER_WIDTH, towerSpeed, towerPosition, towerPoints };
});