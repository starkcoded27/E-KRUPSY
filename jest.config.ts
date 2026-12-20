import type { Config } from 'jest';
import nextJest from 'next/jest';

const createJestConfig = nextJest({
  // Path ke root aplikasi Next.js untuk memuat next.config dan .env
  dir: './',
});

const config: Config = {
  coverageProvider: 'v8',
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
    '^lucide-react$': '<rootDir>/node_modules/lucide-react/dist/cjs/lucide-react.js',
  },
  testMatch: [
    '**/__tests__/**/*.(test|spec).[jt]s?(x)',
    '**/?(*.)+(test|spec).[jt]s?(x)',
  ],
  collectCoverageFrom: [
    'lib/pricing.ts',
    'app/dashboard/staff-pembungkus/components/pembungkus-qc-modal.tsx',
    'lib/stock-sync.ts',
    'lib/chart-data.ts',
    'app/dashboard/pelanggan/components/pelanggan-cart-drawer.tsx',
  ],
};

export default createJestConfig(config);
