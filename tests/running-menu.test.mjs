import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const { outputText } = ts.transpileModule(readFileSync(new URL('../src/game-menu.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, jsxFactory: 'element' },
});
const element = (type, { key, ...props }) => ({ type, key, props });
const exports = {};
let steps, inject;
const mocks = {
  '@decky/api': { callable: () => () => {} },
  './cache': { SessionCache: class {} },
  '@decky/ui': {
    createReactTreePatcher(path, handler) {
      steps = path;
      inject = handler;
      return (_, tree) => { tree.patched = true; };
    },
    findInReactTree: (tree, match) => match(tree) ? tree : null,
  },
};
vm.runInNewContext(outputText, { exports, element, require: name => mocks[name] ?? {} });
const patch = exports.createRunningMenuPatch(() => {});
const app = { appid: 42 };
const row = () => {};
const action = key => element(row, { key, text: key, onActivate() {} });

test('selects running app alongside main menu and stream controls', () => {
  const siblings = [element(row, {}), element(row, { stream: {}, visible: true })];
  const menu = { props: { children: { props: { children: siblings } } } };
  patch(menu);
  assert.equal(menu.patched, undefined);
  const controls = element(row, { app, visible: false });
  siblings.push(controls);
  patch(menu);
  assert.equal(menu.patched, true);
  assert.equal(steps[0](menu), controls);
  const inner = element(row, { app, collapsible: true });
  const nav = element(row, { app, navRef: {} });
  assert.equal(steps[1](inner), inner);
  assert.equal(steps[2](nav), nav);
});

test('uses native row once, including shortcuts without details or exit', () => {
  for (const keys of [['details', 'notes', 'exit'], ['controller-settings', 'exit'], ['notes']]) {
    const windows = {};
    const tree = { props: { children: [keys.map(action), windows] } };
    inject([{ app }], tree);
    inject([{ app }], tree);
    const [items, tail] = tree.props.children;
    assert.equal(tail, windows);
    assert.equal(items.length, keys.length + 1);
    assert.equal(items[1].key, 'nexus-game-achievements');
    assert.equal(items[1].props.Row, row);
    assert.equal(items[1].props.appId, 42);
  }
});
