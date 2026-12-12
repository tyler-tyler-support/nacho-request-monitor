# Getting Started with Nacho Request MVP Refactor

## Quick Start (5 minutes)

### 1. Install Dependencies

```bash
cd nacho-request-refactor
npm install
```

### 2. Build the Extension

```bash
# Development build (fast, with source maps)
npm run build

# Or watch mode (rebuilds on file changes)
npm run dev
```

### 3. Load in Chrome

1. Open Chrome
2. Navigate to `chrome://extensions/`
3. Enable "Developer mode" (toggle in top right)
4. Click "Load unpacked"
5. Select the `dist/` folder in this project
6. Extension should appear with placeholder UI

### 4. Verify Build

- Click the extension icon in Chrome toolbar
- Should see "Nacho Request Monitor (MVP)" popup
- Should show "Foundation Complete ✅" message

### 5. Run Tests

```bash
# Run all tests
npm test

# Watch mode (re-run on changes) - great for TDD
npm run test:watch

# Coverage report
npm run test:coverage
```

## Current Foundation

✅ **Complete:**
- TypeScript configuration
- Webpack build system
- React rendering pipeline
- Jest testing framework
- Storage abstraction layer
- Utility functions (formatters, domain helpers)
- First passing test

🚧 **Next to Build:**
- Background service worker (RequestMonitor)
- Redux store setup
- Request table component
- Filtering logic
- Sorting logic

## Development Workflow

### TDD Approach (Recommended)

1. **Write test first**
   ```bash
   npm run test:watch
   ```

2. **Write implementation** until test passes

3. **Refactor** while keeping tests green

### Example: Adding a New Utility

```typescript
// 1. Write test: src/shared/utils/myUtil.test.ts
describe('myNewFunction', () => {
  it('does what I expect', () => {
    expect(myNewFunction('input')).toBe('expected output');
  });
});

// 2. Implement: src/shared/utils/myUtil.ts
export function myNewFunction(input: string): string {
  return 'expected output';
}

// 3. Import and use in components
```

## Project Structure Tour

```
nacho-request-refactor/
├── src/
│   ├── background/
│   │   └── index.ts              # Service worker entry (placeholder)
│   ├── popup/
│   │   ├── index.tsx             # React app entry
│   │   └── App.tsx               # Root component (placeholder)
│   ├── shared/
│   │   ├── types/
│   │   │   ├── LogEntry.ts       # TypeScript interfaces
│   │   │   └── index.ts
│   │   ├── services/
│   │   │   └── StorageService.ts # Chrome storage abstraction
│   │   └── utils/
│   │       ├── formatters.ts     # Date/duration formatting
│   │       ├── formatters.test.ts # ✅ Tests passing!
│   │       └── domain.ts         # Domain parsing
│   └── manifest.json             # Chrome extension manifest
├── dist/                         # Build output (git-ignored)
├── package.json
├── tsconfig.json
├── webpack.config.js
└── jest.config.js
```

## Key Files to Know

### Type Definitions
- `src/shared/types/LogEntry.ts` - Core data structures

### Storage Abstraction
- `src/shared/services/StorageService.ts` - Testable storage layer
- Usage:
  ```typescript
  // Production
  const storage = new ChromeStorageService();
  
  // Testing
  const storage = new MockStorageService();
  ```

### Utilities
- `src/shared/utils/formatters.ts` - Date/duration helpers
- `src/shared/utils/domain.ts` - URL/domain parsing

## Next Implementation Steps

### Phase 1: Background Worker (Week 1)

**Goal:** Capture failed requests and store them

**Tasks:**
1. Create `RequestMonitor` service
2. Listen to `chrome.webRequest.onCompleted`
3. Filter for:
   - Status != 200
   - Has `X-Socrata-RequestId` header
   - Same domain as current tab
4. Parse request details (API version, resource type, etc.)
5. Store in chrome.storage via `StorageService`
6. Write tests for each service

**Files to Create:**
- `src/background/services/RequestMonitor.ts`
- `src/background/services/RequestMonitor.test.ts`
- `src/background/services/StorageManager.ts`
- `src/background/services/StorageManager.test.ts`

### Phase 2: Redux Store (Week 2)

**Goal:** Centralized state management

**Tasks:**
1. Setup Redux store with Redux Toolkit
2. Create slices (logsSlice, filtersSlice, uiSlice)
3. Create custom hooks (useLogs, useFilters)
4. Write tests for reducers and hooks

**Files to Create:**
- `src/popup/store/index.ts`
- `src/popup/store/slices/logsSlice.ts`
- `src/popup/store/slices/logsSlice.test.ts`
- `src/popup/hooks/useLogs.ts`
- `src/popup/hooks/useLogs.test.ts`

### Phase 3: UI Components (Week 3-4)

**Goal:** Functional Requests tab

**Tasks:**
1. Create Header component
2. Create RequestTable component
3. Create RequestRow component
4. Create FilterPanel component
5. Implement sorting
6. Implement filtering
7. Write component tests

**Files to Create:**
- `src/popup/components/Header/Header.tsx`
- `src/popup/components/RequestsTab/RequestTable.tsx`
- `src/popup/components/RequestsTab/RequestRow.tsx`
- `src/popup/components/RequestsTab/FilterPanel.tsx`
- Tests for each component

## Testing Philosophy

### What to Test

✅ **Do test:**
- Business logic (utilities, formatters, parsers)
- Service classes (RequestMonitor, StorageManager)
- Redux reducers and actions
- Component behavior (clicks, filtering, sorting)
- Custom hooks

❌ **Don't test:**
- Implementation details
- Third-party libraries
- Trivial code (getters/setters)

### Example Test

```typescript
// Good: Tests behavior, not implementation
it('filters out logs with unselected status codes', () => {
  const logs = [
    { status: 404, ... },
    { status: 500, ... },
  ];
  const filters = { statuses: { '4xx': false, '5xx': true } };
  
  const result = applyFilters(logs, filters);
  
  expect(result).toHaveLength(1);
  expect(result[0].status).toBe(500);
});

// Bad: Tests implementation
it('calls filter function with correct arguments', () => {
  const spy = jest.spyOn(utils, 'filter');
  applyFilters(logs, filters);
  expect(spy).toHaveBeenCalledWith(...);
});
```

## Common Commands

```bash
# Development
npm run dev              # Watch mode, rebuilds on changes
npm run build            # Production build
npm run type-check       # TypeScript validation

# Testing
npm test                 # Run all tests
npm run test:watch       # Watch mode
npm run test:coverage    # Coverage report

# Code Quality
npm run lint             # Check for issues
npm run lint:fix         # Auto-fix issues
```

## Comparing to Original

Use the original extension as your reference:

```bash
# Original extension
cd ../nacho-request

# Open a file to see expected behavior
code popup/popup.js     # See how request table works
code background.js      # See how monitoring works
```

## Troubleshooting

### Build fails with "Module not found"

```bash
# Clean install
rm -rf node_modules package-lock.json
npm install
```

### Extension doesn't load in Chrome

1. Check `dist/` folder exists and has files
2. Check `dist/manifest.json` is present
3. Check browser console for errors

### Tests fail with "Cannot find module"

```bash
# Make sure paths in jest.config.js match your imports
# Check tsconfig.json paths match
```

### React not rendering

1. Check browser console in popup DevTools
2. Verify `dist/popup.html` includes `<div id="root"></div>`
3. Check `dist/popup.js` was built

## Getting Help

- Check `README.md` for architecture overview
- Read original extension code for expected behavior
- Review test files for usage examples

## Next Session Checklist

Before starting next implementation session:

1. ✅ Pull latest code
2. ✅ Run `npm install` (check for new deps)
3. ✅ Run `npm test` (verify foundation is solid)
4. ✅ Run `npm run build` (verify build works)
5. ✅ Pick next task from Phase 1/2/3 above
6. ✅ Write test first (TDD)
7. ✅ Implement until test passes
8. ✅ Commit with descriptive message

## Success Metrics

Foundation is complete when:

- ✅ `npm install` succeeds
- ✅ `npm run build` produces `dist/` folder
- ✅ Extension loads in Chrome
- ✅ Popup shows React UI
- ✅ `npm test` runs and passes
- ✅ At least one test file exists and passes

**All metrics met! Ready for Phase 1. 🚀**
