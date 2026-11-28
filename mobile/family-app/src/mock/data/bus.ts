/** Bus 3, Route Bopal East (driver Suresh Rana, demo cast). Stop names are Ahmedabad localities. */
export const ROUTE = {
  routeName: 'Route 3 · Bopal East',
  tripLabel: 'Morning pickup',
  vehicleNumber: 'GJ 01 AB 1234',
  driver: { name: 'Suresh Rana', initials: 'SR', mobile: '9825060002' },
  alertBeforeMinutes: 5,
  stops: [
    { id: 'st_1', name: 'Ghuma Gam', lat: 23.0372, lng: 72.4461, time: '6:55 am' },
    { id: 'st_2', name: 'Bopal Crossroads', lat: 23.0333, lng: 72.4637, time: '7:01 am' },
    { id: 'st_3', name: 'Sterling City', lat: 23.0354, lng: 72.4752, time: '7:07 am' },
    { id: 'st_4', name: 'South Bopal', lat: 23.0235, lng: 72.4738, time: '7:13 am' },
    { id: 'st_5', name: 'Ambli Road', lat: 23.0305, lng: 72.4891, time: '7:20 am' },
    { id: 'st_6', name: 'Prahladnagar Garden', lat: 23.0126, lng: 72.5088, time: '7:27 am', isMyStop: true },
    { id: 'st_7', name: 'Shilaj Circle', lat: 23.0563, lng: 72.486, time: '7:35 am' },
    { id: 'st_8', name: 'Thaltej Cross Road', lat: 23.0506, lng: 72.5101, time: '7:42 am' },
    { id: 'st_9', name: 'Demo School Bopal', lat: 23.0472, lng: 72.5166, time: '7:50 am' },
  ],
};

/** Minutes the demo bus takes to reach the family's stop; then the loop starts again. */
export const DEMO_TRIP_MINUTES = 6;
