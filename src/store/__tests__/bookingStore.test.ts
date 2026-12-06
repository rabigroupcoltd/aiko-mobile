import { MAX_DROPOFFS, allDropoffs, useBookingStore } from '@/store/bookingStore';
import type { Place } from '@/types/models';

const place = (name: string): Place => ({
  id: name,
  name,
  address: name,
  lat: 9.6,
  lng: 6.5,
  placeId: null,
  category: null,
  source: 'CACHED',
  isDefault: false,
});

const names = () =>
  allDropoffs(useBookingStore.getState()).map((stop) => `${stop.place?.name ?? '-'}/${stop.phone || '-'}`);

describe('booking store: multi-drop', () => {
  beforeEach(() => useBookingStore.getState().reset());

  it('starts with one drop-off', () => {
    expect(names()).toEqual(['-/-']);
  });

  it(`adds drop-offs up to ${MAX_DROPOFFS} in all`, () => {
    const s = useBookingStore.getState();
    s.addDropoff();
    s.addDropoff();
    s.addDropoff();
    expect(allDropoffs(useBookingStore.getState())).toHaveLength(MAX_DROPOFFS);
  });

  it('sets each drop-off by its index', () => {
    const s = useBookingStore.getState();
    s.addDropoff();
    s.addDropoff();
    s.setDropoffAt(0, place('A'));
    s.setDropoffAt(1, place('B'));
    s.setDropoffAt(2, place('C'));
    s.setDropoffPhoneAt(0, '0801');
    s.setDropoffPhoneAt(2, '0803');
    expect(names()).toEqual(['A/0801', 'B/-', 'C/0803']);
    expect(useBookingStore.getState().dropoff?.name).toBe('A');
  });

  it('removing the first drop-off moves the next one up', () => {
    const s = useBookingStore.getState();
    s.addDropoff();
    s.addDropoff();
    s.setDropoffAt(0, place('A'));
    s.setDropoffAt(1, place('B'));
    s.setDropoffAt(2, place('C'));
    s.setDropoffPhoneAt(1, '0802');
    s.removeDropoffAt(0);
    expect(names()).toEqual(['B/0802', 'C/-']);
  });

  it('removing a middle drop-off keeps the order', () => {
    const s = useBookingStore.getState();
    s.addDropoff();
    s.addDropoff();
    s.setDropoffAt(0, place('A'));
    s.setDropoffAt(1, place('B'));
    s.setDropoffAt(2, place('C'));
    s.removeDropoffAt(1);
    expect(names()).toEqual(['A/-', 'C/-']);
  });

  it('reset clears the extra drop-offs', () => {
    const s = useBookingStore.getState();
    s.addDropoff();
    s.setDropoffAt(1, place('B'));
    s.reset();
    expect(names()).toEqual(['-/-']);
  });
});
