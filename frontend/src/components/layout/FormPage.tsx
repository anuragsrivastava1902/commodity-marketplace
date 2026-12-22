import { createContext, useContext, useEffect } from 'react';

// A page that is showing a form with its own bar at the bottom tells the layout, so the layout
// can hide the bottom menu and the footer and show a Back link (only while the form is open).
export const FormPageContext = createContext<(open: boolean) => void>(() => undefined);

export function useFormPage(open: boolean) {
  const set = useContext(FormPageContext);
  useEffect(() => {
    set(open);
    return () => set(false);
  }, [open, set]);
}
