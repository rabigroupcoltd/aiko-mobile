import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { OrderChatScreen } from '@/screens/common/OrderChatScreen';
import { HomeScreen } from '@/screens/passenger/HomeScreen';
import { MapPickerScreen } from '@/screens/passenger/MapPickerScreen';
import { MatchingScreen } from '@/screens/passenger/MatchingScreen';
import { OrderReviewScreen } from '@/screens/passenger/OrderReviewScreen';
import { RiderFoundScreen } from '@/screens/passenger/RiderFoundScreen';
import { TrackOrdersScreen } from '@/screens/passenger/TrackOrdersScreen';
import { ROUTES } from './routes';
import type { PassengerStackParamList } from './types';

const Stack = createNativeStackNavigator<PassengerStackParamList>();

export function PassengerStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name={ROUTES.PASSENGER_HOME} component={HomeScreen} />
      <Stack.Screen
        name={ROUTES.MAP_PICKER}
        component={MapPickerScreen}
        options={{ animation: 'slide_from_bottom' }}
      />
      <Stack.Screen name={ROUTES.ORDER_REVIEW} component={OrderReviewScreen} />
 
      <Stack.Screen
        name={ROUTES.MATCHING}
        component={MatchingScreen}
        options={{ animation: 'fade', gestureEnabled: false }}
      />
      <Stack.Screen
        name={ROUTES.RIDER_FOUND}
        component={RiderFoundScreen}
        options={{ animation: 'slide_from_bottom', gestureEnabled: false }}
      />
      <Stack.Screen name={ROUTES.TRACK_ORDERS} component={TrackOrdersScreen} />
      <Stack.Screen name={ROUTES.ORDER_CHAT} component={OrderChatScreen} />
    </Stack.Navigator>
  );
}
