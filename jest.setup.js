// async-storage 3 ships its in-memory mock as an ES module whose default export is the legacy store
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, ...require('@react-native-async-storage/async-storage/jest') }));
