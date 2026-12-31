// @vitest-environment jsdom
import { createElement } from 'react';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { TextBody } from '@/components/compare/TextCard';

it('houdt opmaak maar laat geen scripts uit een document door', () => {
  const contentHtml = '<p><strong>Vet</strong> <a href="javascript:alert(1)">bron</a><img src="x" onerror="alert(1)"></p>';
  const { container } = render(createElement(TextBody, { text: { content: '', contentHtml } }));
  expect(container.querySelector('strong')!.textContent).toBe('Vet');
  expect(container.innerHTML).not.toMatch(/javascript:|onerror/);
});
