export const initializeApp = () => ({});
export const getFirestore = () => ({});
export const doc = () => 'pages/homepage';
export const onSnapshot = (_record, _options, next, error) => window.__mockStore.subscribe(next, error);
export const setDoc = (_record, value) => window.__mockStore.write(value);
