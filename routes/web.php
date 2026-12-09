<?php

use Illuminate\Support\Facades\Route;

// Frontend LTrans disajikan statis dari public/app (http://localhost:8000/app/)
Route::redirect('/', '/app/');
