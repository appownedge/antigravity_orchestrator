import type { WorkspaceSection } from '../api/controlTowerApi';

export function generateExampleSections(): WorkspaceSection[] {
  return [
    {
      id: 'sec-1',
      name: 'App Foundation',
      status: 'done',
      risk: 'green',
      whatItIs: 'Core app shell with Vite + React + TypeScript setup',
      paths: ['src/', 'package.json', 'tsconfig.json'],
      dependsOn: [],
      doneMeans: [
        'Vite project initialized',
        'TypeScript configured with strict mode',
        'TailwindCSS integrated',
        'Folder structure created',
      ],
    },
    {
      id: 'sec-2',
      name: 'User Authentication',
      status: 'in_progress',
      risk: 'amber',
      whatItIs: 'JWT-based auth with login/signup flows',
      paths: ['src/auth/', 'src/components/auth/'],
      dependsOn: ['sec-1'],
      doneMeans: [
        'Auth context setup',
        'Login/signup forms created',
        'JWT token logic implemented',
        'Protected routes working',
      ],
    },
    {
      id: 'sec-3',
      name: 'Dashboard UI',
      status: 'planned',
      risk: 'green',
      whatItIs: 'Main dashboard with stats cards and data visualization',
      paths: ['src/components/dashboard/', 'src/pages/Dashboard.tsx'],
      dependsOn: ['sec-1'],
      doneMeans: [
        'Dashboard layout created',
        'Stats cards built',
        'Data visualization added',
        'Responsive design implemented',
      ],
    },
    {
      id: 'sec-4',
      name: 'API Integration',
      status: 'planned',
      risk: 'green',
      whatItIs: 'Backend API client with error handling',
      paths: ['src/api/', 'src/utils/apiClient.ts'],
      dependsOn: ['sec-1'],
      doneMeans: [
        'API client created',
        'TypeScript types defined',
        'Error handling implemented',
        'Request/response interceptors added',
      ],
    },
    {
      id: 'sec-5',
      name: 'Settings Module',
      status: 'planned',
      risk: 'green',
      whatItIs: 'User preferences and account settings',
      paths: ['src/components/settings/', 'src/pages/Settings.tsx'],
      dependsOn: ['sec-1', 'sec-2'],
      doneMeans: [
        'Settings UI created',
        'Form validation added',
        'Preferences saved to backend',
        'User can update profile',
      ],
    },
  ];
}
