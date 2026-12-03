/* global jest */
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// Selector nativo de fecha/hora: en pruebas es un elemento con `onValueChange` invocable.
jest.mock('@react-native-community/datetimepicker', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Selector = (props) => React.createElement(View, props);
  return { __esModule: true, default: Selector, DateTimePickerAndroid: { open: jest.fn() } };
});
