// picker 类型过滤解析测试（纯函数，无需启动服务）
// 用法：node --experimental-default-type=module test/picker-typefilter.test.mjs
// 覆盖：内置 '*.ext' 预设、宿主去点格式（含连字符）、多值分隔、非法值兜底
import assert from 'node:assert/strict'
import { typeFilterExts } from '../src/picker/client/list.js'

const cases = [
  ['*.jpg; *.png', ['jpg', 'png']],
  ['*.u32-earth-json', ['u32-earth-json']],
  ['u32-earth-json', ['u32-earth-json']],
  ['u32-earth-group-json,u32-earth-obj-json', ['u32-earth-group-json', 'u32-earth-obj-json']],
  ['png,jpg', ['png', 'jpg']],
  ['.md', ['md']],
  ['*', null],
  [null, null],
  ['', null],
  ['a b', null],
]

for (const [input, expected] of cases) {
  assert.deepEqual(typeFilterExts(input), expected, `typeFilterExts(${JSON.stringify(input)})`)
}

console.log(`PASS ${cases.length} cases — typeFilterExts 兼容 *.ext 与去点格式（含连字符）`)
