import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Alert,
  Dimensions,
  ActivityIndicator,
  Switch,
  Modal
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { Camera } from 'expo-camera';

const { width, height } = Dimensions.get('window');

// 1. Sabit Restoran Veritabanı (Mst Özel Verileri)
const SEEDED_RESTAURANTS = [
  {
    id: 'rest-360-ist',
    name: '360 İstanbul',
    latitude: 41.0322,
    longitude: 28.9765,
    address: 'İstiklal Cd. Mısır Apt. No:163/8, Beyoğlu, İstanbul',
    rating: '4.6',
    cuisine: 'Akdeniz & Türk',
    reviews: [
      { id: 'r1', author: 'Ceren K.', rating: '5', text: 'Manzarası tek kelimeyle harika. İstanbul\'u izleyerek yemek çok güzeldi.', time: '3 gün önce' },
      { id: 'r2', author: 'Mehmet A.', rating: '4', text: 'Mezeler çok taze ve lezzetliydi, servis hızlı.', time: '1 hafta önce' }
    ]
  },
  {
    id: 'rest-mikla',
    name: 'Mikla Restaurant',
    latitude: 41.0308,
    longitude: 28.9748,
    address: 'The Marmara Pera, Meşrutiyet Cd. No:15, Beyoğlu, İstanbul',
    rating: '4.8',
    cuisine: 'Modern Anadolu',
    reviews: [
      { id: 'r3', author: 'Caner T.', rating: '5', text: 'Yeni Anadolu mutfağının başyapıtı. Kesinlikle denenmeli.', time: '2 gün önce' }
    ]
  },
  {
    id: 'rest-ciya',
    name: 'Çiya Sofrası',
    latitude: 40.9892,
    longitude: 29.0261,
    address: 'Caferağa Mh, Güneşlibahçe Sk. No:43, Kadıköy, İstanbul',
    rating: '4.7',
    cuisine: 'Geleneksel Anadolu',
    reviews: [
      { id: 'r4', author: 'Selin O.', rating: '5', text: 'Unutulmaya yüz tutmuş harika yöresel yemekler sunuluyor.', time: '5 gün önce' }
    ]
  }
];

export default function App() {
  // Uygulama Sekmeleri: 'nav' (Navigasyon), 'reviews' (Restoranlar), 'offline' (Çevrimdışı), 'ar' (AR Kamera)
  const [activeTab, setActiveTab] = useState('nav');
  const [isOfflineMode, setIsOfflineMode] = useState(false);

  // Navigasyon ve Konum Durumları
  const [currentLocation, setCurrentLocation] = useState({ lat: 41.037, lng: 28.979 }); // Taksim, İstanbul
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [travelMode, setTravelMode] = useState('DRIVING'); // DRIVING, WALKING, BICYCLING
  const [steps, setSteps] = useState([]);
  const [routeCoordinates, setRouteCoordinates] = useState([]);
  const [isNavigating, setIsNavigating] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  // Favoriler, Harita Katmanları & Restoranlar
  const [favoriteRoutes, setFavoriteRoutes] = useState([]);
  const [routeName, setRouteName] = useState('');
  const [showTraffic, setShowTraffic] = useState(true);
  const [selectedRestaurant, setSelectedRestaurant] = useState(null);

  // Çevrimdışı Mod Durumları
  const [downloadedZones, setDownloadedZones] = useState([]);
  const [isDownloading, setIsDownloading] = useState(false);

  // AR Kamera Durumları
  const [hasCameraPermission, setHasCameraPermission] = useState(null);
  const [arObjects, setArObjects] = useState([
    { id: 1, title: 'Kuzey Yönü', distance: '120m', top: '30%', left: '40%' },
    { id: 2, title: 'İstiklal Caddesi Hedefi', distance: '350m', top: '50%', left: '20%' }
  ]);

  // Simülasyon Referansı
  const simulationIntervalRef = useRef(null);

  // İlk Kurulum: Favorileri Yükle ve Kamera İznini İste
  useEffect(() => {
    loadFavorites();
    requestCameraPermission();
    loadDownloadedZones();
  }, []);

  const requestCameraPermission = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    setHasCameraPermission(status === 'granted');
  };

  const loadFavorites = async () => {
    try {
      const saved = await AsyncStorage.getItem('mst_favorites');
      if (saved) setFavoriteRoutes(JSON.parse(saved));
    } catch (e) {
      console.log('Favoriler yüklenemedi');
    }
  };

  const saveFavorites = async (routes) => {
    try {
      await AsyncStorage.setItem('mst_favorites', JSON.stringify(routes));
      setFavoriteRoutes(routes);
    } catch (e) {
      console.log('Favoriler kaydedilemedi');
    }
  };

  const loadDownloadedZones = async () => {
    try {
      const saved = await AsyncStorage.getItem('mst_offline_zones');
      if (saved) setDownloadedZones(JSON.parse(saved));
    } catch (e) {
      console.log('Çevrimdışı bölgeler yüklenemedi');
    }
  };

  // Yol Tarifi Al / Rota Hesapla
  const handleGetDirections = () => {
    if (!origin.trim() || !destination.trim()) {
      Alert.alert('Hata', 'Lütfen başlangıç ve bitiş noktalarını giriniz.');
      return;
    }

    // Çevrimdışı Rota Hesaplama Simülasyonu
    if (isOfflineMode) {
      const activeZone = downloadedZones.find(z => z.isDownloaded);
      if (!activeZone) {
        Alert.alert('Çevrimdışı Hata', 'Çevrimdışı modda rota alabilmek için önce bir bölge indirmeniz gerekir!');
        return;
      }
    }

    // Koordinatları Simüle Et (Açılış Merkezli)
    const startCoord = { latitude: 41.033, longitude: 28.977 };
    const endCoord = { latitude: 41.037, longitude: 28.979 };

    const simulatedSteps = [
      { text: '<b>Mst Başlangıç Noktası</b> konumundan harekete başlayın.', distance: '100 m', duration: '1 dk' },
      { text: '<b>Caddede düz ilerleyin</b> ve sola dönün.', distance: '450 m', duration: '3 dk' },
      { text: 'Hedefiniz <b>Mst Navigasyon</b> ile sağda kalacaktır.', distance: '200 m', duration: '1 dk' }
    ];

    const simulatedPath = [
      startCoord,
      { latitude: 41.034, longitude: 28.977 },
      { latitude: 41.035, longitude: 28.978 },
      { latitude: 41.036, longitude: 28.978 },
      endCoord
    ];

    setSteps(simulatedSteps);
    setRouteCoordinates(simulatedPath);
    Alert.alert('Rota Çizildi', 'Mst Navigasyon rotanızı başarıyla oluşturdu. Başlat butonuna basarak simülasyonu başlatabilirsiniz.');
  };

  // Navigasyon Simülasyonunu Başlat/Durdur
  const handleStartNavigation = () => {
    if (steps.length === 0) {
      Alert.alert('Uyarı', 'Lütfen önce rota tarifi alın.');
      return;
    }

    setIsNavigating(true);
    setCurrentStepIndex(0);

    let index = 0;
    if (simulationIntervalRef.current) clearInterval(simulationIntervalRef.current);

    simulationIntervalRef.current = setInterval(() => {
      index++;
      if (index >= steps.length) {
        clearInterval(simulationIntervalRef.current);
        setIsNavigating(false);
        Alert.alert('Ulaşıldı', 'Hedef noktaya başarıyla vardınız!');
        return;
      }
      setCurrentStepIndex(index);
    }, 4000);
  };

  const handleStopNavigation = () => {
    if (simulationIntervalRef.current) clearInterval(simulationIntervalRef.current);
    setIsNavigating(false);
  };

  // Favori Ekleme
  const handleAddFavorite = () => {
    if (!origin.trim() || !destination.trim()) {
      Alert.alert('Hata', 'Lütfen geçerli bir rota girin.');
      return;
    }

    const name = routeName.trim() || `${origin} - ${destination}`;
    const newFav = {
      id: `fav-${Date.now()}`,
      name,
      origin,
      destination,
      travelMode
    };

    const updated = [newFav, ...favoriteRoutes];
    saveFavorites(updated);
    setRouteName('');
    Alert.alert('Başarılı', 'Rota favorilerinize eklendi!');
  };

  // Favori Rota Yükle
  const handleLoadFav = (fav) => {
    setOrigin(fav.origin);
    setDestination(fav.destination);
    setTravelMode(fav.travelMode);
    setActiveTab('nav');
  };

  // Çevrimdışı Bölge İndirme Simülasyonu
  const handleDownloadZone = async (city) => {
    setIsDownloading(true);
    setTimeout(async () => {
      const newZone = {
        id: `zone-${Date.now()}`,
        name: `${city} Çevrimdışı Bölge`,
        size: '42 MB',
        isDownloaded: true
      };
      const updated = [newZone, ...downloadedZones];
      setDownloadedZones(updated);
      await AsyncStorage.setItem('mst_offline_zones', JSON.stringify(updated));
      setIsDownloading(false);
      Alert.alert('İndirme Tamamlandı', `${city} bölgesi başarıyla hafızaya kaydedildi!`);
    }, 3000);
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Üst Başlık */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Mst Navigasyon Asistanı</Text>
          <Text style={styles.headerSub}>Gerçek Zamanlı Akıllı Yol Tarifi</Text>
        </View>
        <View style={styles.connectionBadge}>
          <Text style={styles.connectionText}>
            {isOfflineMode ? '⚠️ Çevrimdışı' : '⚡ Çevrimiçi'}
          </Text>
        </View>
      </View>

      {/* Menü Sekmeleri */}
      <View style={styles.tabContainer}>
        {[
          { key: 'nav', label: '🧭 Rota' },
          { key: 'reviews', label: '🍽️ Mekanlar' },
          { key: 'offline', label: '💾 Çevrimdışı' },
          { key: 'ar', label: '📷 AR Cam' }
        ].map(tab => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tabButton, activeTab === tab.key && styles.tabButtonActive]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Ana İçerik Ekranları */}
      <View style={styles.content}>
        {activeTab === 'nav' && (
          <ScrollView style={styles.tabContent}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>📍 Mst Rota Planlayıcı</Text>
              
              <TextInput
                style={styles.input}
                placeholder="A: Başlangıç Noktası (Örn: Kadıköy)"
                value={origin}
                onChangeText={setOrigin}
              />
              <TextInput
                style={styles.input}
                placeholder="B: Bitiş Noktası (Örn: Beyoğlu)"
                value={destination}
                onChangeText={setDestination}
              />

              {/* Ulaşım Modu Seçimi */}
              <View style={styles.modeContainer}>
                {[
                  { key: 'DRIVING', label: '🚗 Otomobil' },
                  { key: 'WALKING', label: '🚶 Yaya' },
                  { key: 'BICYCLING', label: '🚲 Bisiklet' }
                ].map(mode => (
                  <TouchableOpacity
                    key={mode.key}
                    style={[styles.modeButton, travelMode === mode.key && styles.modeButtonActive]}
                    onPress={() => setTravelMode(mode.key)}
                  >
                    <Text style={[styles.modeText, travelMode === mode.key && styles.modeTextActive]}>
                      {mode.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={styles.actionButton} onPress={handleGetDirections}>
                <Text style={styles.actionButtonText}>Yol Tarifi Al</Text>
              </TouchableOpacity>
            </View>

            {/* Navigasyon Aktif Paneli */}
            {steps.length > 0 && (
              <View style={[styles.card, styles.navCard]}>
                <Text style={styles.navHeader}>🗣️ Sesli Asistan & Yönlendirme</Text>
                <Text style={styles.navStepText}>
                  {steps[currentStepIndex]?.text.replace(/<\/?[^>]+(>|$)/g, "")}
                </Text>
                
                <View style={styles.navControls}>
                  {!isNavigating ? (
                    <TouchableOpacity style={styles.navPlayButton} onPress={handleStartNavigation}>
                      <Text style={styles.navButtonText}>Navigasyonu Başlat</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity style={styles.navStopButton} onPress={handleStopNavigation}>
                      <Text style={styles.navButtonText}>Durdur</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {/* Favoriler Bölümü */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>❤️ Favori Rotalarım</Text>
              {origin && destination ? (
                <View style={styles.favAddContainer}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    placeholder="Bu Rotaya İsim Ver (Örn: Ev-Okul)"
                    value={routeName}
                    onChangeText={setRouteName}
                  />
                  <TouchableOpacity style={styles.favAddBtn} onPress={handleAddFavorite}>
                    <Text style={styles.favAddBtnText}>Ekle</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {favoriteRoutes.map(fav => (
                <TouchableOpacity
                  key={fav.id}
                  style={styles.favItem}
                  onPress={() => handleLoadFav(fav)}
                >
                  <Text style={styles.favItemName}>{fav.name}</Text>
                  <Text style={styles.favItemDetail}>{fav.origin} ➔ {fav.destination}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        )}

        {activeTab === 'reviews' && (
          <ScrollView style={styles.tabContent}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>🍽️ Çevredeki Popüler Restoranlar</Text>
              {SEEDED_RESTAURANTS.map(rest => (
                <TouchableOpacity
                  key={rest.id}
                  style={styles.restItem}
                  onPress={() => setSelectedRestaurant(rest)}
                >
                  <View style={styles.restRow}>
                    <Text style={styles.restName}>{rest.name}</Text>
                    <Text style={styles.restRating}>⭐ {rest.rating}</Text>
                  </View>
                  <Text style={styles.restCuisine}>{rest.cuisine}</Text>
                  <Text style={styles.restAddress}>{rest.address}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {selectedRestaurant && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>💬 {selectedRestaurant.name} Yorumları</Text>
                {selectedRestaurant.reviews.map(review => (
                  <View key={review.id} style={styles.reviewItem}>
                    <View style={styles.restRow}>
                      <Text style={styles.reviewAuthor}>{review.author}</Text>
                      <Text style={styles.reviewRating}>⭐ {review.rating}/5</Text>
                    </View>
                    <Text style={styles.reviewText}>{review.text}</Text>
                    <Text style={styles.reviewTime}>{review.time}</Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        )}

        {activeTab === 'offline' && (
          <ScrollView style={styles.tabContent}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>💾 Çevrimdışı Harita İndir</Text>
              <Text style={styles.cardSub}>
                İnternet bağlantınız olmasa bile Mst ile yol tarifi almaya devam edin.
              </Text>

              <View style={styles.offlineToggleRow}>
                <Text style={styles.offlineToggleLabel}>Çevrimdışı Modu Etkinleştir</Text>
                <Switch value={isOfflineMode} onValueChange={setIsOfflineMode} />
              </View>

              {isDownloading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="small" color="#10b981" />
                  <Text style={styles.loadingText}>Harita verileri güvenli şekilde indiriliyor...</Text>
                </View>
              ) : (
                <View style={styles.downloadButtons}>
                  <TouchableOpacity style={styles.downloadBtn} onPress={() => handleDownloadZone('İstanbul')}>
                    <Text style={styles.downloadBtnText}>📥 İstanbul Haritasını İndir</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.downloadBtn} onPress={() => handleDownloadZone('Ankara')}>
                    <Text style={styles.downloadBtnText}>📥 Ankara Haritasını İndir</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>📦 İndirilmiş Bölgeler ({downloadedZones.length})</Text>
              {downloadedZones.map(zone => (
                <View key={zone.id} style={styles.downloadedItem}>
                  <Text style={styles.zoneName}>{zone.name}</Text>
                  <Text style={styles.zoneSize}>{zone.size} • Çevrimdışı Kullanıma Hazır</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        )}

        {activeTab === 'ar' && (
          <View style={styles.arContainer}>
            {hasCameraPermission ? (
              <Camera style={StyleSheet.absoluteFillObject} type={Camera.Constants?.Type?.back}>
                {/* Yapay Zeka AR Yönlendirme Katmanları */}
                {arObjects.map(obj => (
                  <View
                    key={obj.id}
                    style={[styles.arBadge, { top: obj.top, left: obj.left }]}
                  >
                    <Text style={styles.arBadgeTitle}>📍 {obj.title}</Text>
                    <Text style={styles.arBadgeDistance}>{obj.distance}</Text>
                  </View>
                ))}
                
                <View style={styles.arFooter}>
                  <Text style={styles.arFooterText}>
                    Mst AI AR Modu Aktif. Kameranızı yola paralel tutun.
                  </Text>
                </View>
              </Camera>
            ) : (
              <View style={styles.arFallback}>
                <Text style={styles.fallbackText}>📷 Kamera İzni Gerekli</Text>
                <Text style={styles.fallbackSub}>
                  AR (Artırılmış Gerçeklik) modunu kullanabilmek için lütfen uygulamanıza kamera erişim izni verin.
                </Text>
                <TouchableOpacity style={styles.actionButton} onPress={requestCameraPermission}>
                  <Text style={styles.actionButtonText}>İzin İste</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc'
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a'
  },
  headerSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2
  },
  connectionBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#f1f5f9'
  },
  connectionText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#475569'
  },
  tabContainer: {
    flexDirection: 'row',
    padding: 10,
    backgroundColor: '#ffffff'
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    marginHorizontal: 3
  },
  tabButtonActive: {
    backgroundColor: '#4f46e5'
  },
  tabText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600'
  },
  tabTextActive: {
    color: '#ffffff'
  },
  content: {
    flex: 1
  },
  tabContent: {
    padding: 15
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 15,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1e293b',
    marginBottom: 12
  },
  cardSub: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 15
  },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: '#f8fafc',
    marginBottom: 10,
    color: '#1e293b'
  },
  modeContainer: {
    flexDirection: 'row',
    marginBottom: 15,
    marginTop: 5
  },
  modeButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    marginHorizontal: 2,
    backgroundColor: '#ffffff'
  },
  modeButtonActive: {
    borderColor: '#10b981',
    backgroundColor: '#f0fdf4'
  },
  modeText: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '600'
  },
  modeTextActive: {
    color: '#10b981'
  },
  actionButton: {
    backgroundColor: '#10b981',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3
  },
  actionButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold'
  },
  navCard: {
    borderColor: '#10b981',
    backgroundColor: '#fdfdfd'
  },
  navHeader: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#10b981',
    marginBottom: 8
  },
  navStepText: {
    fontSize: 14,
    color: '#334155',
    lineHeight: 20
  },
  navControls: {
    marginTop: 15
  },
  navPlayButton: {
    backgroundColor: '#4f46e5',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center'
  },
  navStopButton: {
    backgroundColor: '#ef4444',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center'
  },
  navButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold'
  },
  favAddContainer: {
    flexDirection: 'row',
    marginBottom: 15,
    alignItems: 'center'
  },
  favAddBtn: {
    backgroundColor: '#ef4444',
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 10,
    marginLeft: 8
  },
  favAddBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold'
  },
  favItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  favItemName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#334155'
  },
  favItemDetail: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 2
  },
  restItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  restRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  restName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#1e293b'
  },
  restRating: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#f59e0b'
  },
  restCuisine: {
    fontSize: 11,
    color: '#4f46e5',
    marginTop: 2
  },
  restAddress: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 2
  },
  reviewItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  reviewAuthor: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#334155'
  },
  reviewRating: {
    fontSize: 11,
    color: '#f59e0b',
    fontWeight: '600'
  },
  reviewText: {
    fontSize: 11,
    color: '#475569',
    marginTop: 4,
    lineHeight: 16
  },
  reviewTime: {
    fontSize: 9,
    color: '#94a3b8',
    marginTop: 4
  },
  offlineToggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    marginBottom: 15
  },
  offlineToggleLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155'
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 20
  },
  loadingText: {
    fontSize: 11,
    color: '#10b981',
    marginTop: 10,
    fontWeight: '600'
  },
  downloadButtons: {
    gap: 8
  },
  downloadBtn: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#f8fafc'
  },
  downloadBtnText: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600',
    textAlign: 'center'
  },
  downloadedItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  zoneName: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#334155'
  },
  zoneSize: {
    fontSize: 10,
    color: '#10b981',
    marginTop: 2,
    fontWeight: '600'
  },
  arContainer: {
    flex: 1,
    backgroundColor: '#000000',
    height: height - 200
  },
  arFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30
  },
  fallbackText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 10
  },
  fallbackSub: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 18
  },
  arBadge: {
    position: 'absolute',
    backgroundColor: 'rgba(79, 70, 229, 0.85)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#ffffff',
    alignItems: 'center'
  },
  arBadgeTitle: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold'
  },
  arBadgeDistance: {
    color: '#cbd5e1',
    fontSize: 10,
    marginTop: 2
  },
  arFooter: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center'
  },
  arFooterText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center'
  }
});