
(function() {
    'use strict';

    // Analytics konfigürasyonu
    const ANALYTICS_CONFIG = {
        apiUrl: 'https://otoparavan-production.up.railway.app/api/analytics',
        domain: window.location.hostname,
        sessionTimeout: 30 * 60 * 1000, // 30 dakika
        heartbeatInterval: 10 * 1000, // 10 saniye
        scrollThresholds: [25, 50, 75, 100],
        maxTimeOnPage: 3600 // 1 saat maksimum
    };

    // Session yönetimi
    let sessionId = getSessionId();
    let sessionStartTime = Date.now();
    let pageStartTime = Date.now();
    let lastActivity = Date.now();
    let scrollDepth = 0;
    let clickCount = 0;
    let heartbeatInterval;
    let isTracking = false;

    // Session ID oluştur veya mevcut olanı al
    function getSessionId() {
        let id = localStorage.getItem('paravan_session_id');
        if (!id) {
            id = 'sess_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            localStorage.setItem('paravan_session_id', id);
        }
        return id;
    }

    // Session'ı yenile
    function refreshSession() {
        const now = Date.now();
        if (now - lastActivity > ANALYTICS_CONFIG.sessionTimeout) {
            sessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            localStorage.setItem('paravan_session_id', sessionId);
            sessionStartTime = now;
        }
        lastActivity = now;
    }

    // Cihaz bilgilerini al
    function getDeviceInfo() {
        const ua = navigator.userAgent;
        let device = 'desktop';
        let browser = 'unknown';
        let os = 'unknown';

        // Cihaz tespiti
        if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
            device = 'mobile';
        } else if (/iPad|Android.*Tablet|Tablet/i.test(ua)) {
            device = 'tablet';
        }

        // Tarayıcı tespiti
        if (ua.includes('Chrome')) browser = 'Chrome';
        else if (ua.includes('Firefox')) browser = 'Firefox';
        else if (ua.includes('Safari') && !ua.includes('Chrome')) browser = 'Safari';
        else if (ua.includes('Edge')) browser = 'Edge';
        else if (ua.includes('MSIE') || ua.includes('Trident/')) browser = 'Internet Explorer';

        // İşletim sistemi tespiti
        if (ua.includes('Windows')) os = 'Windows';
        else if (ua.includes('Mac')) os = 'macOS';
        else if (ua.includes('Linux')) os = 'Linux';
        else if (ua.includes('Android')) os = 'Android';
        else if (ua.includes('iOS')) os = 'iOS';

        return { device, browser, os };
    }

    // Ekran çözünürlüğü
    function getScreenResolution() {
        return screen.width + 'x' + screen.height;
    }

    // Dil bilgisi
    function getLanguage() {
        return navigator.language || navigator.userLanguage || 'unknown';
    }

    // UTM parametrelerini al
    function getUTMParams() {
        const urlParams = new URLSearchParams(window.location.search);
        return {
            utmSource: urlParams.get('utm_source') || '',
            utmMedium: urlParams.get('utm_medium') || '',
            utmCampaign: urlParams.get('utm_campaign') || '',
            utmTerm: urlParams.get('utm_term') || '',
            utmContent: urlParams.get('utm_content') || ''
        };
    }

    // IP adresi ve lokasyon bilgisi (basit implementasyon)
    async function getLocationInfo() {
        try {
            // IP adresi için basit bir servis (gerçek projede daha güvenilir servis kullanın)
            const response = await fetch('https://ipapi.co/json/');
            const data = await response.json();
            return {
                ip: data.ip || 'unknown',
                country: data.country_name || 'unknown',
                city: data.city || 'unknown'
            };
        } catch (error) {
            console.warn('Lokasyon bilgisi alınamadı:', error);
            return {
                ip: 'unknown',
                country: 'unknown',
                city: 'unknown'
            };
        }
    }

    // Analytics verilerini gönder
    async function sendAnalytics(data) {
        try {
            const response = await fetch(ANALYTICS_CONFIG.apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    action: 'track',
                    domain: ANALYTICS_CONFIG.domain,
                    data: data
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            return await response.json();
        } catch (error) {
            console.warn('Analytics veri gönderimi başarısız:', error);
        }
    }

    // Sayfa yüklendiğinde tracking başlat
    function startTracking() {
        if (isTracking) return;
        isTracking = true;

        // Sayfa yüklendiğinde ilk kayıt
        trackPageView();

        // Heartbeat başlat
        startHeartbeat();

        // Event listener'ları ekle
        addEventListeners();

        console.log('Paravan Analytics tracking başlatıldı');
    }

    // Sayfa görüntüleme kaydı
    async function trackPageView() {
        const locationInfo = await getLocationInfo();
        const deviceInfo = getDeviceInfo();
        const utmParams = getUTMParams();

        const data = {
            ip: locationInfo.ip,
            userAgent: navigator.userAgent,
            referrer: document.referrer,
            page: window.location.pathname,
            country: locationInfo.country,
            city: locationInfo.city,
            device: deviceInfo.device,
            browser: deviceInfo.browser,
            os: deviceInfo.os,
            screenResolution: getScreenResolution(),
            language: getLanguage(),
            sessionId: sessionId,
            timeOnPage: 0,
            scrollDepth: 0,
            clicks: 0,
            conversion: false,
            ...utmParams
        };

        await sendAnalytics(data);
    }

    // Heartbeat başlat
    function startHeartbeat() {
        heartbeatInterval = setInterval(() => {
            const timeOnPage = Math.floor((Date.now() - pageStartTime) / 1000);
            
            // Maksimum süre kontrolü
            if (timeOnPage > ANALYTICS_CONFIG.maxTimeOnPage) {
                timeOnPage = ANALYTICS_CONFIG.maxTimeOnPage;
            }

            // Güncelleme verilerini gönder
            sendAnalytics({
                sessionId: sessionId,
                timeOnPage: timeOnPage,
                scrollDepth: scrollDepth,
                clicks: clickCount
            });
        }, ANALYTICS_CONFIG.heartbeatInterval);
    }

    // Event listener'ları ekle
    function addEventListeners() {
        // Scroll tracking
        let maxScroll = 0;
        window.addEventListener('scroll', () => {
            const scrollPercent = Math.round((window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)) * 100);
            maxScroll = Math.max(maxScroll, scrollPercent);
            
            // Scroll threshold'lara ulaşıldığında kaydet
            ANALYTICS_CONFIG.scrollThresholds.forEach(threshold => {
                if (scrollPercent >= threshold && scrollDepth < threshold) {
                    scrollDepth = threshold;
                }
            });
        });

        // Click tracking
        document.addEventListener('click', () => {
            clickCount++;
        });

        // Sayfa değişimi tracking
        window.addEventListener('beforeunload', () => {
            const timeOnPage = Math.floor((Date.now() - pageStartTime) / 1000);
            
            // Son veriyi gönder
            sendAnalytics({
                sessionId: sessionId,
                timeOnPage: timeOnPage,
                scrollDepth: scrollDepth,
                clicks: clickCount
            });
        });

        // Visibility change tracking
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                // Sayfa gizlendiğinde
                const timeOnPage = Math.floor((Date.now() - pageStartTime) / 1000);
                sendAnalytics({
                    sessionId: sessionId,
                    timeOnPage: timeOnPage,
                    scrollDepth: scrollDepth,
                    clicks: clickCount
                });
            } else {
                // Sayfa tekrar görünür olduğunda
                pageStartTime = Date.now();
                refreshSession();
            }
        });

        // Focus/blur tracking
        window.addEventListener('focus', () => {
            refreshSession();
        });

        window.addEventListener('blur', () => {
            const timeOnPage = Math.floor((Date.now() - pageStartTime) / 1000);
            sendAnalytics({
                sessionId: sessionId,
                timeOnPage: timeOnPage,
                scrollDepth: scrollDepth,
                clicks: clickCount
            });
        });
    }

    // Conversion tracking fonksiyonu
    window.trackConversion = function(conversionData = {}) {
        const timeOnPage = Math.floor((Date.now() - pageStartTime) / 1000);
        
        sendAnalytics({
            sessionId: sessionId,
            timeOnPage: timeOnPage,
            scrollDepth: scrollDepth,
            clicks: clickCount,
            conversion: true,
            ...conversionData
        });
    };

    // Custom event tracking
    window.trackEvent = function(eventName, eventData = {}) {
        const timeOnPage = Math.floor((Date.now() - pageStartTime) / 1000);
        
        sendAnalytics({
            sessionId: sessionId,
            timeOnPage: timeOnPage,
            scrollDepth: scrollDepth,
            clicks: clickCount,
            customEvent: eventName,
            customEventData: eventData
        });
    };

    // DOM yüklendiğinde tracking başlat
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startTracking);
    } else {
        startTracking();
    }

    // Global değişkenler
    window.ParavanAnalytics = {
        trackConversion: window.trackConversion,
        trackEvent: window.trackEvent,
        sessionId: sessionId,
        config: ANALYTICS_CONFIG
    };

})(); 