import { View } from 'react-native';

import { useTheme } from '../theme/useTheme';

export function Divider() {
  const { color, size } = useTheme();
  return <View style={{ height: size.hairline, backgroundColor: color.hairline }} />;
}
