/* =============================================================
   config.js — 前端运行配置
   -------------------------------------------------------------
   地图：单一引擎（js/map.js 自绘 OpenStreetMap 瓦片，零 API Key、零外部 JS）
   换瓦片源只需要改这里的 osm 段，不需要动任何逻辑代码。
   ============================================================= */
window.BENTO_CONFIG = {
  osm: {
    /* 默认：OSM 官方瓦片（免费、免 Key）
       日本境内建议换成国土地理院「地理院タイル」，把下面两行替换为：
         tileUrl: 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',
         attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>'
       也可以换成任意 XYZ 模板（MapTiler / Carto / 自建瓦片服务）。 */
    tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',

    /* 最大缩放级别（OSM 19；地理院地圖 18） */
    maxZoom: 19
  }
};
