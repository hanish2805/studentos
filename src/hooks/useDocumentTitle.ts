import { useEffect } from 'react';

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title.includes('StudentOS') ? title : `${title} — StudentOS`;
  }, [title]);
}
