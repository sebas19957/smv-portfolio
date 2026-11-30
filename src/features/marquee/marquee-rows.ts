import type { TechId } from '../../i18n';

/**
 * Technologies on the tech marquee, one list per row (the first row in the display face, the
 * second in mono). Every entry is also a cell of the skills grid, which is why the strip can stay
 * fully `aria-hidden`: it repeats content the page already lists.
 */
export const MARQUEE_ROWS: readonly (readonly TechId[])[] = [
  ['react', 'nextjs', 'typescript', 'angular', 'nodejs', 'nestjs', 'postgresql', 'flutter', 'tailwind', 'graphql', 'supabase', 'docker'],
  [
    'javascript',
    'redux',
    'zustand',
    'vite',
    'dart',
    'expo',
    'kotlin',
    'express',
    'mongodb',
    'mysql',
    'sqlserver',
    'firebase',
    'python',
    'dotnet',
    'aws',
    'vercel',
    'githubActions',
    'jest',
    'testingLibrary',
    'github',
    'html',
    'css',
    'php',
    'wordpress',
  ],
];
