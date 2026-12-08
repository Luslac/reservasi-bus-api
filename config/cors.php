<?php

return [
    'paths' => ['api/*'],
    'allowed_methods' => ['*'],
    // Frontend bawaan (public/app) satu domain dengan API sehingga tidak butuh CORS.
    // Untuk frontend yang dijalankan terpisah, isi CORS_ALLOWED_ORIGINS (pisahkan dengan koma) di .env.
    'allowed_origins' => array_values(array_filter(array_map('trim', explode(',', env(
        'CORS_ALLOWED_ORIGINS',
        'http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080,http://127.0.0.1:8080,http://localhost:3000'
    ))))),
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => false,
];
