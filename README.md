# Nacho Request Monitor - MVP Refactor

**Status:** ✅ MVP Complete - Architecture Proven

A modern Chrome extension for monitoring and debugging failed HTTP requests on Socrata-powered data portals. Built with TypeScript, React, Redux Toolkit, and comprehensive testing.

## 🎯 MVP Status

### ✅ Complete (All Tests Passing)
- **Request monitoring** - Background service worker (33 tests)
- **Storage abstraction** - Testable ChromeStorage wrapper
- **Redux store** - State management with memoized selectors (13 tests)
- **UI components** - Table, filters, stats with shadcn/ui
- **Filtering** - Status codes, methods, URL pattern
- **Sorting** - All columns clickable
- **Utilities** - Date/duration formatters (14 tests)
- **Type safety** - Full TypeScript coverage
- **Total: 60 tests passing**

### ❌ Deferred (Post-MVP)
- Graph, API, Cases, Calendar, Tools, Automate tabs
- Dynamics CRM integration
- Sumo Logic integration
- Export functionality (CSV/JSON)
- Options page

## Tech Stack

| Component | Technology | Why |
|-----------|-----------|-----|
| **Language** | TypeScript 5 | Type safety, better DX |
| **UI Framework** | React 18 | Component reusability, mature ecosystem |
| **State Management** | Redux Toolkit | DevTools, middleware for storage sync |
| **Build System** | Webpack 5 | Chrome extension support, code splitting |
| **Testing** | Jest + React Testing Library | Industry standard |
| **Date Formatting** | date-fns | Lightweight, tree-shakeable |
| **Linting** | ESLint + Airbnb config | Code quality |

## Project Structure

```
nacho-request-refactor/
├── src/
│   ├── background/          # Service worker
│   │   ├── index.ts
│   │   └── services/
│   │       ├── RequestMonitor.ts
│   │       ├── StorageManager.ts
│   │       └── BadgeManager.ts
│   ├── popup/               # React UI
│   │   ├── index.tsx
│   │   ├── App.tsx
│   │   ├── components/
│   │   ├── hooks/
│   │   └── store/
│   ├── shared/              # Shared code
│   │   ├── types/
│   │   ├── services/
│   │   │   └── StorageService.ts  # Abstraction layer
│   │   └── utils/
│   │       ├── formatters.ts
│   │       └── domain.ts
│   └── manifest.json
├── tests/                   # Integration & E2E tests
├── webpack.config.js
├── tsconfig.json
└── package.json
```

## Getting Started

### Prerequisites
- Node.js 18+
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Build for development (with watch)
npm run dev

# Build for production
npm run build

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Type check
npm run type-check

# Lint
npm run lint
```

### Loading in Chrome

1. Build the extension: `npm run build`
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked"
5. Select the `dist/` folder

## Development Workflow

1. **Make changes** in `src/`
2. **Watch mode** rebuilds automatically (`npm run dev`)
3. **Refresh extension** in `chrome://extensions/`
4. **Test your changes** in the browser
5. **Write tests** for new functionality
6. **Run tests** before committing (`npm test`)

## Testing Strategy

- **Unit Tests**: 80%+ coverage for utilities, services, components
- **Integration Tests**: Request capture flow, storage sync
- **Manual Testing**: Load extension and verify functionality

### Running Tests

```bash
# Run all tests
npm test

# Watch mode (re-run on changes)
npm run test:watch

# Coverage report
npm run test:coverage
```

## Architecture Highlights

### Storage Abstraction

```typescript
// Easy to mock for testing
interface IStorageService {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
}

// Production: uses chrome.storage
const storage = new ChromeStorageService();

// Testing: uses in-memory map
const storage = new MockStorageService();
```

### Type Safety

```typescript
// All data structures are typed
interface LogEntry {
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  status: number;
  duration: number | null;
  // ... more fields
}
```

### Component Architecture

```typescript
// Small, focused components (50-150 lines)
const RequestRow: React.FC<Props> = ({ log }) => {
  const colorClass = getDurationColorClass(log.duration, avgDuration);
  
  return (
    <tr>
      <StatusCell status={log.status} />
      <MethodCell method={log.method} />
      <UrlCell url={log.url} />
      <DurationCell duration={log.duration} colorClass={colorClass} />
    </tr>
  );
};
```

## Comparison: Original vs Refactor

| Metric | Original | Refactor (MVP Target) |
|--------|----------|----------------------|
| **Test Coverage** | 0% | 80%+ |
| **TypeScript** | 0% | 100% |
| **popup.js lines** | 6,496 | ~2,000 (split into components) |
| **Largest file** | 6,496 | < 300 |
| **Build time** | N/A | < 10s |
| **Hot reload** | Manual refresh | < 2s |

## Success Criteria

This MVP is successful if:

1. ✅ Request monitoring works (captures non-200 with X-Socrata-RequestId)
2. ✅ Logs display correctly in popup
3. ✅ Filtering and sorting work
4. ✅ Test suite passes with 80%+ coverage
5. ✅ TypeScript compiles with no errors
6. ✅ Code is modular (no files > 300 lines)
7. ✅ Extension loads and functions in Chrome

## Next Steps (Post-MVP)

1. Add remaining tabs (Graph, API, Cases, etc.)
2. Migrate Dynamics CRM integration
3. Add Sumo Logic integration
4. Implement export functionality
5. Build options page
6. E2E testing with Playwright
7. Performance optimization
8. Migration guide for users

## Original Extension

The original extension lives at:
- Path: `../nacho-request` (sibling checkout)
- Used as reference for expected behavior
- Both versions can coexist during development

## Contributing

1. Create feature branch
2. Write tests first (TDD)
3. Implement feature
4. Ensure all tests pass
5. Lint and type-check
6. Submit PR

## License

Same as original Nacho Request extension.
