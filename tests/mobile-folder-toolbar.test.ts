import test from 'node:test';
import assert from 'node:assert/strict';
import { BROWSE_CURRENT_FOLDER_COMMAND, installMobileFolderToolbar } from '../src/utils/mobileFolderToolbar.ts';

const id = 'fjg-file-focus-duo';
const command = `${id}:${BROWSE_CURRENT_FOLDER_COMMAND}`;

test('inserts the command third once, preserving the other toolbar buttons', () => {
    const storage = new Map<string, string>();
    const keys = { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => { storage.set(key, value); } };
    let current = ['delete', 'copy', 'folder-tree', 'bold', command, command];
    const vault = {
        getConfig: () => current,
        setConfig: (key: string, next: string[]) => { assert.equal(key, 'mobileToolbarCommands'); current = next; },
    };
    assert.equal(installMobileFolderToolbar(vault, 'test', id, keys), true);
    assert.deepEqual(current, ['delete', 'copy', command, 'folder-tree', 'bold']);
    // Later customization or removal by the owner stays in place.
    current = ['delete','copy','bold'];
    assert.equal(installMobileFolderToolbar(vault, 'test', id, keys), false);
    assert.deepEqual(current, ['delete','copy','bold']);
});

test('does not initialize or overwrite an unsupported toolbar setting', () => {
    const keys = { getItem: () => null, setItem: () => assert.fail('unexpected write') };
    const vault = { getConfig: () => ({ unexpected: true }), setConfig: () => assert.fail('unexpected write') };
    assert.equal(installMobileFolderToolbar(vault, 'test', id, keys), false);
});
