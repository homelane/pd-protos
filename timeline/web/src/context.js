import { createContext, useContext } from 'react';

// Role, plan-as-of date and their setters, shared by every view.
export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);
