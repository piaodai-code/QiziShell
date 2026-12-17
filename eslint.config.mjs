import globals from 'globals';

const bugRules = {
  'no-const-assign': 'error',
  'no-dupe-args': 'error',
  'no-dupe-class-members': 'error',
  'no-dupe-keys': 'error',
  'no-func-assign': 'error',
  'no-redeclare': 'error',
  'no-self-assign': 'error',
  'no-undef': 'error',
  'no-unreachable': 'error',
  'no-unsafe-negation': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
};

const rendererFiles = [
  'about.js',
  'agent-files-view.js',
  'app.js',
  'composer-attachments-ui.js',
  'forward-and-multiselect-ui.js',
  'handoff-ui.js',
  'history-archive-client.js',
  'settings-ui.js',
  'automation.js',
  'chat-timeline.js',
  'code-block.js',
  'composer-markdown-input.js',
  'copy-edit.js',
  'history.js',
  'keepalive.js',
  'maintaining.js',
  'monitoring.js',
  'meeting-help.js',
  'meeting-preset-store.js',
  'meeting-ui.js',
  'meeting-view.js',
  'message-view.js',
  'token.js',
  'tool-stream.js',
  'update.js',
];

const sharedRendererFiles = [
  'copy-edit-model.js',
  'message-compose.js',
  'message-time.js',
  'meeting-common.js',
];

const pageGlobals = {
  CopyEditModel: 'readonly',
  DOMPurify: 'readonly',
  marked: 'readonly',
  MessageCompose: 'readonly',
  MessageTime: 'readonly',
  QiziMarkdownEditor: 'readonly',
};

export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'vendor/**',
      'shellchat-*/**',
      '.backup-*/**',
      '.pre-rollback-*/**',
      'keepalive-bundle/**',
      '**/*.min.js',
      'main-test2.js',
      'main.js.bak-test',
    ],
  },
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: globals.node,
    },
    rules: bugRules,
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.node,
    },
    rules: bugRules,
  },
  {
    files: rendererFiles,
    languageOptions: {
      sourceType: 'script',
      globals: {
        ...globals.browser,
        ...pageGlobals,
      },
    },
  },
  {
    files: ['phone/sw.js'],
    languageOptions: {
      sourceType: 'script',
      globals: globals.serviceworker,
    },
  },
  {
    files: ['phone/ui/**/*.js'],
    languageOptions: {
      sourceType: 'module',
      globals: globals.browser,
    },
  },
  {
    files: ['keepalive-preload.js', 'automation-preload.js', 'token-preload.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
  },
  {
    files: ['scripts/codemirror-entry.js'],
    languageOptions: {
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
  },
  {
    files: ['scripts/markdown-live.mjs'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
  },
  {
    files: sharedRendererFiles,
    languageOptions: {
      sourceType: 'script',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...pageGlobals,
      },
    },
  },
];
