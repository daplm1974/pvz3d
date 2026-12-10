(function () {
  'use strict';
  const PV = window.PV;
  const W = (PV.Waves = { n: 0, t: 0, state: 'waiting', queue: 0, spawnT: 0, bannerT: 0 });

  W.level = 'normal';
  W.cfg = PV.LEVELS.normal;
  W.setLevel = function (k) {
    if (PV.LEVELS[k]) { W.level = k; W.cfg = PV.LEVELS[k]; }
  };
  W.reset = function () {
    W.n = 0; W.t = 0; W.state = 'waiting'; W.queue = 0; W.spawnT = 0; W.bannerT = 0;
  };

  W.start = function () {
    W.n++;
    W.queue = PV.WAVES.base + PV.WAVES.per * (W.n - 1);
    W.t = 0; W.spawnT = 0; W.state = 'spawning';
    W.bannerT = 3;
    if (PV.Audio) PV.Audio.horn();
  };

  W.lose = function () {
    W.state = 'lost';
    if (PV.Audio) PV.Audio.lose();
  };

  W.update = function (dt) {
    if (W.state === 'won' || W.state === 'lost') return;
    W.t += dt;
    if (W.state === 'waiting') {
      if (W.t >= (W.n === 0 ? W.cfg.first : W.cfg.gap)) W.start();
    } else if (W.state === 'spawning') {
      W.spawnT += dt;
      if (W.queue > 0 && W.spawnT >= W.cfg.interval) {
        W.spawnT = 0;
        W.queue--;
        // wave mix: cones from wave 2, runners from wave 3
        const roll = Math.random();
        let type = 'basic';
        if (W.n >= 4 && roll < 0.18) type = 'bucket';
        else if (W.n >= 3 && roll < 0.40) type = 'run';
        else if (W.n >= 2 && roll < 0.65) type = 'cone';
        PV.Zombies.spawn((Math.random() * PV.GRID.rows) | 0, 7.5, type);
      }
      if (W.queue <= 0) W.state = 'waiting';
    }
    if (W.bannerT > 0) W.bannerT -= dt;
    if (W.n >= W.cfg.count && W.queue <= 0 && PV.Zombies.list.length === 0) {
      W.state = 'won';
      if (PV.Audio) PV.Audio.win();
    }
  };
})();