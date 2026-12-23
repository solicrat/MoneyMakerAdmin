// Каталог и идентификаторы тем совпадают с Android-приложением.
const ASSETS = {
  "BTC": {
    "ticker": "BTCUSDT",
    "name": "Bitcoin",
    "currency": "USDT"
  },
  "NVDA": {
    "ticker": "NVDA",
    "name": "NVIDIA",
    "currency": "USD"
  },
  "BRENT": {
    "ticker": "BR",
    "name": "Нефть Brent",
    "currency": "USD"
  },
  "SBER": {
    "ticker": "SBER",
    "name": "Сбербанк",
    "currency": "₽"
  },
  "KO": {
    "ticker": "KO",
    "name": "Coca-Cola",
    "currency": "USD"
  },
  "AAPL": {
    "ticker": "AAPL",
    "name": "Apple",
    "currency": "USD"
  },
  "MSFT": {
    "ticker": "MSFT",
    "name": "Microsoft",
    "currency": "USD"
  },
  "YDEX": {
    "ticker": "YDEX",
    "name": "Яндекс",
    "currency": "₽"
  },
  "VTBR": {
    "ticker": "VTBR",
    "name": "ВТБ",
    "currency": "₽"
  },
  "GAZP": {
    "ticker": "GAZP",
    "name": "Газпром",
    "currency": "₽"
  },
  "ETH": {
    "ticker": "ETHUSDT",
    "name": "Ethereum",
    "currency": "USDT"
  },
  "ALIBABA": {
    "ticker": "09988",
    "name": "Alibaba Group",
    "currency": "HKD"
  },
  "XIAOMI": {
    "ticker": "01810",
    "name": "Xiaomi Corporation",
    "currency": "HKD"
  },
  "GOLD": {
    "ticker": "GC=F",
    "name": "Золото",
    "currency": "USD"
  },
  "SILVER": {
    "ticker": "SI=F",
    "name": "Серебро",
    "currency": "USD"
  },
  "AMZN": {
    "ticker": "AMZN",
    "name": "Amazon",
    "currency": "USD"
  },
  "GOOGL": {
    "ticker": "GOOGL",
    "name": "Alphabet",
    "currency": "USD"
  },
  "META": {
    "ticker": "META",
    "name": "Meta Platforms",
    "currency": "USD"
  },
  "TSLA": {
    "ticker": "TSLA",
    "name": "Tesla",
    "currency": "USD"
  },
  "AMD": {
    "ticker": "AMD",
    "name": "AMD",
    "currency": "USD"
  },
  "JPM": {
    "ticker": "JPM",
    "name": "JPMorgan Chase",
    "currency": "USD"
  },
  "LKOH": {
    "ticker": "LKOH",
    "name": "Лукойл",
    "currency": "₽"
  },
  "ROSN": {
    "ticker": "ROSN",
    "name": "Роснефть",
    "currency": "₽"
  },
  "T": {
    "ticker": "T",
    "name": "Т-Технологии",
    "currency": "₽"
  },
  "GMKN": {
    "ticker": "GMKN",
    "name": "Норникель",
    "currency": "₽"
  },
  "SOL": {
    "ticker": "SOLUSDT",
    "name": "Solana",
    "currency": "USDT"
  },
  "XRP": {
    "ticker": "XRPUSDT",
    "name": "XRP",
    "currency": "USDT"
  },
  "TENCENT": {
    "ticker": "00700",
    "name": "Tencent",
    "currency": "HKD"
  },
  "MEITUAN": {
    "ticker": "03690",
    "name": "Meituan",
    "currency": "HKD"
  },
  "JD": {
    "ticker": "09618",
    "name": "JD.com",
    "currency": "HKD"
  },
  "BAIDU": {
    "ticker": "09888",
    "name": "Baidu",
    "currency": "HKD"
  },
  "BYD": {
    "ticker": "01211",
    "name": "BYD",
    "currency": "HKD"
  },
  "COPPER": {
    "ticker": "HG=F",
    "name": "Медь",
    "currency": "USD"
  },
  "PLATINUM": {
    "ticker": "PL=F",
    "name": "Платина",
    "currency": "USD"
  },
  "PALLADIUM": {
    "ticker": "PA=F",
    "name": "Палладий",
    "currency": "USD"
  },
  "ALUMINUM": {
    "ticker": "ALI=F",
    "name": "Алюминий",
    "currency": "USD"
  }
};
const LESSONS = [
  [
    "candles",
    "Цена, свечи и таймфреймы"
  ],
  [
    "orders",
    "Стакан, спред и заявки"
  ],
  [
    "risk",
    "Размер позиции, комиссия и риск"
  ],
  [
    "trend",
    "Тренд, объём и уровни"
  ],
  [
    "exchange",
    "Как устроены торги акциями"
  ],
  [
    "earnings",
    "Отчётность и дивиденды"
  ],
  [
    "stock-news",
    "Реакция акций на новости"
  ],
  [
    "spot",
    "Торговые пары и спотовый рынок"
  ],
  [
    "liquidity",
    "Волатильность и ликвидность"
  ],
  [
    "btc-practice",
    "Риск сделки на примере Bitcoin"
  ]
];
const SCENARIOS = {
  "UPTREND": "Восходящий тренд",
  "DOWNTREND": "Нисходящий тренд",
  "RANGE": "Боковик",
  "BREAKOUT": "Пробой уровня",
  "FALSE_BREAKOUT": "Ложный пробой",
  "BOUNCE": "Отскок от поддержки",
  "VOLATILITY": "Всплеск волатильности",
  "ILLIQUID": "Падение ликвидности",
  "GOOD_NEWS": "Позитивная новость",
  "BAD_NEWS": "Негативная новость"
};
