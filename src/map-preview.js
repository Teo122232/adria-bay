const places = {
  tribunj: {
    name: 'Tribunj',
    coordinates: [43.75339, 15.74491],
    description: 'Historischer Ortskern auf einer kleinen Halbinsel westlich von Vodice.',
    zoom: 16,
    primary: true
  },
  vodice: {
    name: 'Vodice',
    coordinates: [43.75881, 15.77692],
    description: 'Die größere Küstenstadt mit Altstadt, Promenade und Marina.',
    zoom: 15,
    primary: true
  },
  srima: {
    name: 'Srima',
    coordinates: [43.74575, 15.80201],
    description: 'Kleiner Küstenort südöstlich von Vodice.',
    zoom: 15,
    primary: false
  },
  logorun: {
    name: 'Logorun',
    coordinates: [43.74353, 15.7505],
    description: 'Kleine Insel direkt vor der Küste bei Tribunj.',
    zoom: 15,
    primary: false
  }
};

const map = L.map('map', {
  zoomControl: false,
  scrollWheelZoom: true,
  preferCanvas: true
});

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  minZoom: 11,
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
  crossOrigin: true
}).addTo(map);
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);

const markerLayer = L.featureGroup().addTo(map);
const markerByPlace = {};

for (const [id, place] of Object.entries(places)) {
  const icon = L.divIcon({
    className: 'place-pin-wrap',
    html: '<div class="place-pin' + (place.primary ? ' primary' : '') + '"></div>',
    iconSize: place.primary ? [18, 18] : [14, 14],
    iconAnchor: place.primary ? [9, 9] : [7, 7]
  });
  const marker = L.marker(place.coordinates, { icon: icon, title: place.name, alt: place.name });
  marker.bindPopup(
    '<div class="popup-title">' + place.name + '</div>' +
    '<div class="popup-text">' + place.description + '</div>'
  );
  marker.addTo(markerLayer);
  markerByPlace[id] = marker;
}

const regionBounds = L.latLngBounds([43.719, 15.714], [43.786, 15.833]);
map.fitBounds(regionBounds, { padding: [22, 22] });

function focusPlace(id) {
  const place = places[id];
  const marker = markerByPlace[id];
  if (!place || !marker) return;
  map.flyTo(place.coordinates, place.zoom, { duration: 0.85 });
  marker.openPopup();
  document.querySelectorAll('.place-button').forEach(button => {
    button.classList.toggle('active', button.dataset.place === id);
  });
}

document.querySelectorAll('[data-place]').forEach(button => {
  button.addEventListener('click', () => focusPlace(button.dataset.place));
});

document.getElementById('fit-region').addEventListener('click', () => {
  map.flyToBounds(regionBounds, { padding: [22, 22], duration: 0.85 });
  document.querySelectorAll('.place-button').forEach(button => button.classList.remove('active'));
});

window.addEventListener('resize', () => map.invalidateSize());
