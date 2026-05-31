import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const expectedTools = [
  'search_products',
  'compare_malls',
  'get_product_details',
  'recommend_for_lesson',
  'build_budget_kit',
  'clear_cache',
];

const transport = new StdioClientTransport({
  command: 'node',
  args: ['dist/combined.js'],
  stderr: 'pipe',
});

const client = new Client({ name: 'teacher-shopping-smoke', version: '0.1.0' });

try {
  await client.connect(transport);
  const result = await client.listTools();
  const names = result.tools.map(tool => tool.name).sort();

  assert.deepEqual(names, [...expectedTools].sort());
  console.log(`Combined MCP smoke passed: ${names.length} tools exposed`);
} finally {
  await client.close();
}
