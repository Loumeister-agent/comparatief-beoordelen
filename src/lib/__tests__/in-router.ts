// Upload vraagt voor het weggaan of dat mag; dat kan alleen met dezelfde soort router als in App.tsx
import { createElement, type ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';

export const inRouter = (element: ReactNode, initialEntries = ['/']) => {
  const router = createMemoryRouter([{ path: '*', element }], { initialEntries });
  return { router, app: createElement(RouterProvider, { router }) };
};
