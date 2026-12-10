// pack 逐字校验：每个 pack 代码块逐行在 HPT src 12 文件里精确匹配
const fs = require('fs');
const path = require('path');
const SRC = 'D:\\xx\\Hillpasstrail-main\\src';
const srcFiles = fs.readdirSync(SRC).filter((f) => f.endsWith('.js'));
const union = srcFiles.map((f) => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');
const packDir = 'D:\\xx\\pvz3d\\skills\\pack';
let grandMiss = 0;
for (const pf of fs.readdirSync(packDir).filter((f) => f.endsWith('.md')).sort()) {
  const txt = fs.readFileSync(path.join(packDir, pf), 'utf8');
  const blocks = [...txt.matchAll(/```(?:js|glsl)\n([\s\S]*?)```/g)].map((m) => m[1]);
  let tot = 0, found = 0;
  const miss = [];
  for (const b of blocks) {
    for (const line of b.split('\n')) {
      if (!line.trim()) continue;
      // 省略标记行豁免：以 "// ..." 开头的行是有意省略标记，不计入逐字校验
      if (/^\s*\/\/\s*\.\.\./.test(line)) continue;
      tot++;
      if (union.includes(line)) found++;
      else miss.push(line.trim().slice(0, 110));
    }
  }
  grandMiss += miss.length;
  console.log(`${pf}: blocks=${blocks.length} lines=${tot} verbatim=${found} miss=${miss.length}`);
  if (miss.length) console.log(miss.map((m) => '   MISS: ' + m).join('\n'));
}
console.log('GRAND MISS:', grandMiss);