import { isBuiltin } from 'node:module'
import { dirname, resolve, sep } from 'node:path'
import tseslint from 'typescript-eslint'
import web from './apps/web/package.json' with { type: 'json' }
import server from './apps/server/package.json' with { type: 'json' }

function literal(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value
  if (node?.type === 'TemplateLiteral' && !node.expressions.length) return node.quasis[0].value.cooked
}

const importBoundary = {
  meta: {
    schema: [{
      type: 'object',
      properties: {
        roots: { type: 'array', items: { type: 'string' } },
        bare: { type: 'array', items: { type: 'string' } },
        builtins: { type: 'boolean' },
        subpaths: { type: 'boolean' },
      },
      required: ['roots', 'bare'],
      additionalProperties: false,
    }],
  },
  create(context) {
    const { roots, bare, builtins, subpaths } = context.options[0]
    const allowedRoots = roots.map(root => resolve(import.meta.dirname, root) + sep)
    function allowed(target) {
      if (/^\.\.?\//.test(target)) {
        const path = resolve(dirname(context.filename), target.split(/[?#]/)[0])
        return allowedRoots.some(root => path.startsWith(root))
      }
      if (builtins && isBuiltin(target)) return true
      if (target.split('/').includes('..')) return false
      const name = target.split('/').slice(0, target.startsWith('@') ? 2 : 1).join('/')
      return bare.includes(name) && (target === name || subpaths)
    }

    function check(node, arg) {
      const target = literal(arg)
      if (typeof target !== 'string') {
        context.report({ node, message: 'dynamic import target must be a literal' })
      } else if (!allowed(target)) {
        context.report({ node, message: `Import '${target}' is outside the package boundary` })
      }
    }
    function declaration(node) {
      if (node.source) check(node, node.source)
    }

    return {
      ImportDeclaration: declaration,
      ExportNamedDeclaration: declaration,
      ExportAllDeclaration: declaration,
      TSImportEqualsDeclaration(node) {
        const ref = node.moduleReference
        if (ref.type === 'TSExternalModuleReference') check(node, ref.expression)
      },
      TSImportType: node => check(node, node.source),
      ImportExpression: node => check(node, node.source),
      "CallExpression[callee.name='require']": node => check(node, node.arguments[0]),
      "NewExpression[callee.name='URL']"(node) {
        const base = node.arguments[1]
        if (base?.object?.type === 'MetaProperty' && base.object.meta.name === 'import'
            && (base.property.name ?? base.property.value) === 'url') {
          check(node, node.arguments[0])
        }
      },
    }
  },
}

const favouriteWritePath = {
  create(context) {
    const write = /\b(insert\s+(or\s+\w+\s+)?into|replace\s+into|update(\s+or\s+\w+)?|delete\s+from)\s+(["`'\[]?\w+["`'\]]?\.)?["`'\[]?favourites["`'\]]?(?!\w)/i
    const report = node => context.report({ node, message: 'Only promoteFavourite may write favourites' })
    const property = node => node.computed ? literal(node.property) : node.property.name
    function table(node, seen = new Set()) {
      if (node?.type === 'MemberExpression') return property(node) === 'favourites'
      if (node?.type !== 'Identifier' || seen.has(node)) return false
      seen.add(node)
      for (let scope = context.sourceCode.getScope(node); scope; scope = scope.upper) {
        const binding = scope.set.get(node.name)
        if (!binding) continue
        return binding.defs.some(({ node: def }) => {
          if (def.type === 'ImportSpecifier') return (def.imported.name ?? def.imported.value) === 'favourites'
          return def.type === 'VariableDeclarator' && def.parent.kind === 'const' && table(def.init, seen)
        })
      }
      return node.name === 'favourites'
    }
    return {
      CallExpression(node) {
        const { callee } = node
        if (callee.type === 'MemberExpression' && ['insert','update','delete'].includes(property(callee))
            && table(node.arguments[0])) report(node)
      },
      Literal(node) {
        if (write.test(literal(node))) report(node)
      },
      TemplateLiteral(node) {
        const sql = node.quasis.map(({ value }, i) =>
          (i ? table(node.expressions[i-1]) ? 'favourites' : '?' : '') + (value.cooked ?? value.raw)).join('')
        if (write.test(sql)) report(node)
      },
    }
  },
}

const translatedAttributes = new Set([
  'alt', 'title', 'placeholder', 'aria-label', 'aria-description', 'aria-placeholder',
  'aria-roledescription', 'aria-valuetext',
])
const jsxLiterals = {
  create(context) {
    function check(node) {
      const text = node.type === 'TemplateLiteral'
        ? node.quasis.map(part => part.value.cooked).join('')
        : node.type === 'JSXText' ? node.value : literal(node)
      if (text && /[\p{L}\p{N}]/u.test(text)) {
        context.report({ node, message: 'Translate user-facing JSX literals with t()' })
      }
    }
    return {
      JSXText: check,
      JSXExpressionContainer(node) {
        if (node.parent.type !== 'JSXAttribute') check(node.expression)
      },
      JSXAttribute(node) {
        if (translatedAttributes.has(node.name.name) && node.value) {
          check(node.value.type === 'JSXExpressionContainer' ? node.value.expression : node.value)
        }
      },
    }
  },
}

const globBan = {
  selector: "MemberExpression[object.type='MetaProperty']:matches([property.name=/^glob/], [property.value=/^glob/])",
  message: 'import.meta.glob bypasses the package boundary',
}
const domain = 'packages/domain'
const domainRules = {
  'no-restricted-syntax': ['error', globBan,
    { selector: 'ImportExpression', message: 'No dynamic import in domain' },
    { selector: "CallExpression[callee.name='require']", message: 'No require in domain' },
    // shortcut: Intl.DateTimeFormat().format() can read the clock, revisit if domain formats dates
    { selector: "CallExpression[callee.name='Date']", message: 'Date() reads the clock' },
    { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Pass a date explicitly' },
  ],
  'no-restricted-properties': ['error',
    { object: 'Date', property: 'now', message: 'Pass the current time explicitly' },
    { object: 'Math', property: 'random', message: 'No randomness in domain' },
  ],
  'no-restricted-globals': ['error', ...[
    'Temporal', 'performance', 'Buffer', 'fetch', 'XMLHttpRequest', 'WebSocket', 'process',
    'globalThis', 'window', 'document', 'navigator', 'localStorage', 'crypto',
  ].map(name => ({ name, message: 'No host globals in domain' }))],
}

export default [
  { ignores: ['**/dist/**', '**/coverage/**', '**/playwright-report/**', 'test-results/**', 'tools/checks/fixtures/**'] },
  ...tseslint.configs.recommended,
  { plugins: { crema: { rules: { 'import-boundary': importBoundary, 'jsx-literals': jsxLiterals, 'favourite-write-path': favouriteWritePath } } } },
  {
    files: ['**/src/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs}', 'packages/domain/test/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs}'],
    rules: {
      '@typescript-eslint/triple-slash-reference': ['error', { path: 'never', types: 'never', lib: 'never' }],
      'no-restricted-syntax': ['error', globBan],
    },
  },
  ...['src', 'test'].map(dir => ({
    files: [`${domain}/${dir}/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs}`],
    rules: {
      ...domainRules,
      'crema/import-boundary': ['error', dir === 'src'
        ? { roots: [domain + '/src'], bare: [] }
        : { roots: [domain + '/src', domain + '/test'], bare: ['vitest', 'fast-check'] }],
    },
  })),
  ...[web, server].map(pkg => {
    const root = pkg === web ? 'apps/web/src' : 'apps/server/src'
    return {
      files: [`${root}/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs}`],
      rules: {
        'crema/import-boundary': ['error', {
          roots: [root], bare: Object.keys(pkg.dependencies), subpaths: true, builtins: pkg === server,
        }],
      },
    }
  }),
  {
    files: ['apps/server/src/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs}'],
    ignores: ['apps/server/src/favourites/promote-favourite.ts'],
    rules: { 'crema/favourite-write-path': 'error' },
  },
  { files: ['apps/web/src/**/*.tsx'], rules: { 'crema/jsx-literals': 'error' } },
  {
    files: ['**/src/**/*.{test,spec}.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', { selector: 'Program', message: 'tests live in test/' }] },
  },
]
