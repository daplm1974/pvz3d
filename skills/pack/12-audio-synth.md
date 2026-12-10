# Pack 12 — WebAudio 程序化音频栈（hud_audio.js）

来源：Hillpasstrail `src/hud_audio.js`（AGPL-3.0）。
pvz3d 对应：audio.js（雨床/合成音简版）；本 pack 是 HPT 完整发动机合成栈 + SFX 索引。
契约：零外部音频文件，全 WebAudio 节点图合成；ctx 在首次用户手势后创建。

## 发动机合成栈（:435-480，逐字节选）
```js
this.engBus.connect(this.extLpf);
this.engBus.connect(this.reverb);
// 4 smooth non-harsh oscillators: Sub-bass sine + Fundamental triangle + Boxer 1.5x pulse + 2x warm sine
this.oscSub   = ctx.createOscillator(); this.oscSub.type   = 'sine';     this.oscSub.frequency.value   = 32;
this.oscFund  = ctx.createOscillator(); this.oscFund.type  = 'triangle'; this.oscFund.frequency.value  = 64;
this.oscPulse = ctx.createOscillator(); this.oscPulse.type = 'triangle'; this.oscPulse.frequency.value = 96;
this.oscHarm  = ctx.createOscillator(); this.oscHarm.type  = 'sine';     this.oscHarm.frequency.value  = 128;

this.gSub   = ctx.createGain(); this.gSub.gain.value   = 0.24;
this.gFund  = ctx.createGain(); this.gFund.gain.value  = 0.14;
this.gPulse = ctx.createGain(); this.gPulse.gain.value = 0.068;
this.gHarm  = ctx.createGain(); this.gHarm.gain.value  = 0.045;

this.oscSub.connect(this.gSub).connect(this.engShaper);
this.oscFund.connect(this.gFund).connect(this.engShaper);
this.oscPulse.connect(this.gPulse).connect(this.engShaper);
this.oscHarm.connect(this.gHarm).connect(this.engShaper);

// Deep exhaust sub-rumble air body (brown noise < 105Hz)
const exhAirSrc = ctx.createBufferSource(); exhAirSrc.buffer = this.bufs.brown; exhAirSrc.loop = true;
this.exhAirF = ctx.createBiquadFilter(); this.exhAirF.type = 'lowpass'; this.exhAirF.frequency.value = 105; this.exhAirF.Q.value = 1.2;
this.exhAirG = ctx.createGain(); this.exhAirG.gain.value = 0.09;
exhAirSrc.connect(this.exhAirF).connect(this.exhAirG).connect(this.engBus);
exhAirSrc.start();

// Warm intake induction breath (pink noise through RPM-tracking resonant bandpass)
const intakeSrc = ctx.createBufferSource(); intakeSrc.buffer = this.bufs.pink; intakeSrc.loop = true;
this.intakeF = ctx.createBiquadFilter(); this.intakeF.type = 'bandpass'; this.intakeF.frequency.value = 280; this.intakeF.Q.value = 1.3;
this.intakeG = ctx.createGain(); this.intakeG.gain.value = 0.04;
intakeSrc.connect(this.intakeF).connect(this.intakeG).connect(this.engBus);
intakeSrc.start();

// Delicate Turbo Spool Whistle (soft sine, never piercing)
this.turboOsc = ctx.createOscillator(); this.turboOsc.type = 'sine'; this.turboOsc.frequency.value = 1650;
this.turboF = ctx.createBiquadFilter(); this.turboF.type = 'bandpass'; this.turboF.frequency.value = 1950; this.turboF.Q.value = 2.2;
this.turboG = ctx.createGain(); this.turboG.gain.value = 0.0;
this.turboOsc.connect(this.turboF).connect(this.turboG).connect(this.extLpf);

// Cockpit Sequential Straight-Cut Gearbox Whine (interior only)
this.gearOsc = ctx.createOscillator(); this.gearOsc.type = 'triangle'; this.gearOsc.frequency.value = 460;
this.gearF = ctx.createBiquadFilter(); this.gearF.type = 'bandpass'; this.gearF.frequency.value = 760; this.gearF.Q.value = 2.6;
this.gearG = ctx.createGain(); this.gearG.gain.value = 0.0;
this.gearOsc.connect(this.gearF).connect(this.gearG).connect(this.intGain);

this.oscSub.start(); this.oscFund.start(); this.oscPulse.start(); this.oscHarm.start();
```

## SFX/环境音 one-shot 索引（同文件，按行号取用）
| 声音 | 行号 | 合成法 |
|---|---|---|
| 撞击/金属刮擦 | :645-700 | osc+noise burst + bandpass 扫频 |
| 雨床/水声 | :725-760 | noise → lowpass + LFO 颤 |
|  UI ping/提示音 | :791-830 | sine ping + triangle body 双振 |
| 收音机 FM Station BGM | :874-981 | 4 台合成载波 + 旋律序列 |
| 涡轮/变速箱连续音 | :469-478 | 见上栈 |

**移植要点**：①发动机 = 4 振子（32/64/96/128 Hz，sine+triangle 混）经
waveshaper 软削 → 外/内双 LPF 分支 ②呼吸感 = brown/pink noise 循环过
RPM 跟踪 bandpass ③turbo/gear 增益默认 0，由 RPM 曲线驱动 ④pvz3d 接入点：
audio.js 可借 4 振子栈做"割草机发动机"或环境低频床；雨床已有（rainBed）。