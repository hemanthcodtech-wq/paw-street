const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, withMainApplication } = require('@expo/config-plugins');

const PACKAGE_NAME = 'com.pawsnear.partner';
const OVERLAY_SUBPKG = `${PACKAGE_NAME}.overlay`;
const SERVICE_CLASS = `${OVERLAY_SUBPKG}.FloatingOverlayService`;

const MODULE_JAVA = `package ${OVERLAY_SUBPKG};

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;

public class FloatingOverlayModule extends ReactContextBaseJavaModule {
  private final ReactApplicationContext reactContext;

  public FloatingOverlayModule(ReactApplicationContext context) {
    super(context);
    this.reactContext = context;
  }

  @NonNull
  @Override
  public String getName() {
    return "FloatingOverlay";
  }

  @ReactMethod
  public void canDrawOverlays(Promise promise) {
    try {
      boolean allowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
          || Settings.canDrawOverlays(reactContext);
      promise.resolve(allowed);
    } catch (Exception e) {
      promise.resolve(false);
    }
  }

  @ReactMethod
  public void requestOverlayPermission(Promise promise) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        Intent intent = new Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:" + reactContext.getPackageName())
        );
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        reactContext.startActivity(intent);
      }
      promise.resolve(true);
    } catch (Exception e) {
      promise.reject("OVERLAY_PERM_ERR", e.getMessage());
    }
  }

  @ReactMethod
  public void showOverlay(
      String apiBaseUrl,
      String authToken,
      String targetOrderId,
      String orderCode,
      String customerName,
      String dropAddress,
      String paymentLabel,
      boolean isArrived,
      Promise promise
  ) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(reactContext)) {
        promise.resolve(false);
        return;
      }
      Intent intent = new Intent(reactContext, FloatingOverlayService.class);
      intent.putExtra("apiBaseUrl", apiBaseUrl != null ? apiBaseUrl : "https://pawsnear.com/api");
      intent.putExtra("authToken", authToken != null ? authToken : "");
      intent.putExtra("targetOrderId", targetOrderId != null ? targetOrderId : "");
      intent.putExtra("orderCode", orderCode != null ? orderCode : "ACTIVE TRIP");
      intent.putExtra("customerName", customerName != null ? customerName : "Pet Parent");
      intent.putExtra("dropAddress", dropAddress != null ? dropAddress : "Delivery Location");
      intent.putExtra("paymentLabel", paymentLabel != null ? paymentLabel : "");
      intent.putExtra("isArrived", isArrived);
      reactContext.startService(intent);
      promise.resolve(true);
    } catch (Exception e) {
      promise.reject("OVERLAY_SHOW_ERR", e.getMessage());
    }
  }

  @ReactMethod
  public void hideOverlay(Promise promise) {
    try {
      Intent intent = new Intent(reactContext, FloatingOverlayService.class);
      reactContext.stopService(intent);
      promise.resolve(true);
    } catch (Exception e) {
      promise.resolve(false);
    }
  }
}
`;

const PACKAGE_JAVA = `package ${OVERLAY_SUBPKG};

import androidx.annotation.NonNull;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class FloatingOverlayPackage implements ReactPackage {
  @NonNull
  @Override
  public List<NativeModule> createNativeModules(@NonNull ReactApplicationContext reactContext) {
    List<NativeModule> modules = new ArrayList<>();
    modules.add(new FloatingOverlayModule(reactContext));
    return modules;
  }

  @NonNull
  @Override
  public List<ViewManager> createViewManagers(@NonNull ReactApplicationContext reactContext) {
    return Collections.emptyList();
  }
}
`;

const SERVICE_JAVA = `package ${OVERLAY_SUBPKG};

import android.app.Service;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.Nullable;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public class FloatingOverlayService extends Service {
  private WindowManager windowManager;
  private LinearLayout rootCard;
  private WindowManager.LayoutParams layoutParams;

  private TextView titleView;
  private TextView customerView;
  private TextView addressView;
  private TextView arrivedBtn;

  private String apiBaseUrl = "https://pawsnear.com/api";
  private String authToken = "";
  private String targetOrderId = "";
  private String orderCode = "ACTIVE TRIP";
  private String customerName = "Pet Parent";
  private String dropAddress = "Delivery Location";
  private boolean arrivedState = false;

  private final Handler mainHandler = new Handler(Looper.getMainLooper());

  private int dp(int v) {
    return Math.round(TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()
    ));
  }

  @Nullable
  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }

  @Override
  public void onCreate() {
    super.onCreate();
    windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
    buildOverlayView();
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    if (intent != null) {
      apiBaseUrl = safeStr(intent.getStringExtra("apiBaseUrl"), "https://pawsnear.com/api");
      authToken = safeStr(intent.getStringExtra("authToken"), "");
      targetOrderId = safeStr(intent.getStringExtra("targetOrderId"), "");
      orderCode = safeStr(intent.getStringExtra("orderCode"), "ACTIVE TRIP");
      customerName = safeStr(intent.getStringExtra("customerName"), "Pet Parent");
      dropAddress = safeStr(intent.getStringExtra("dropAddress"), "Delivery Location");
      arrivedState = intent.getBooleanExtra("isArrived", false);
      bindData();
    }
    return START_NOT_STICKY;
  }

  private String safeStr(String v, String fallback) {
    return (v != null && !v.trim().isEmpty()) ? v.trim() : fallback;
  }

  private void bindData() {
    if (titleView != null) {
      titleView.setText("Paws Near • " + orderCode);
    }
    if (customerView != null) {
      customerView.setText(customerName);
    }
    if (addressView != null) {
      addressView.setText(dropAddress);
    }
    updateArrivedButtonUi();
  }

  private void updateArrivedButtonUi() {
    if (arrivedBtn == null) return;
    GradientDrawable bg = new GradientDrawable();
    bg.setCornerRadius(dp(8));
    if (arrivedState) {
      bg.setColor(Color.parseColor("#16A34A"));
      arrivedBtn.setBackground(bg);
      arrivedBtn.setText("Arrived ✓ (Tap App)");
    } else {
      bg.setColor(Color.parseColor("#7C3AED"));
      arrivedBtn.setBackground(bg);
      arrivedBtn.setText("Mark Arrived");
    }
  }

  private void buildOverlayView() {
    if (windowManager == null || rootCard != null) return;

    int overlayType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
        ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        : WindowManager.LayoutParams.TYPE_PHONE;

    layoutParams = new WindowManager.LayoutParams(
        dp(228),
        WindowManager.LayoutParams.WRAP_CONTENT,
        overlayType,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
        PixelFormat.TRANSLUCENT
    );
    layoutParams.gravity = Gravity.TOP | Gravity.END;
    layoutParams.x = dp(12);
    layoutParams.y = dp(96);

    rootCard = new LinearLayout(this);
    rootCard.setOrientation(LinearLayout.VERTICAL);
    rootCard.setPadding(dp(11), dp(9), dp(11), dp(10));
    GradientDrawable cardBg = new GradientDrawable();
    cardBg.setColor(Color.parseColor("#0F172A"));
    cardBg.setCornerRadius(dp(14));
    cardBg.setStroke(dp(1), Color.parseColor("#FFB703"));
    rootCard.setBackground(cardBg);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
      rootCard.setElevation(dp(10));
    }

    // Header Row (drag handle + title + close X)
    LinearLayout headerRow = new LinearLayout(this);
    headerRow.setOrientation(LinearLayout.HORIZONTAL);
    headerRow.setGravity(Gravity.CENTER_VERTICAL);

    titleView = new TextView(this);
    titleView.setText("Paws Near • Live Trip");
    titleView.setTextColor(Color.parseColor("#FFB703"));
    titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
    titleView.setTypeface(Typeface.DEFAULT_BOLD);
    titleView.setMaxLines(1);
    titleView.setEllipsize(TextUtils.TruncateAt.END);
    LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
    headerRow.addView(titleView, titleLp);

    TextView closeBtn = new TextView(this);
    closeBtn.setText("  ✕");
    closeBtn.setTextColor(Color.parseColor("#CBD5E1"));
    closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
    closeBtn.setTypeface(Typeface.DEFAULT_BOLD);
    closeBtn.setOnClickListener(v -> stopSelf());
    headerRow.addView(closeBtn);
    rootCard.addView(headerRow);

    customerView = new TextView(this);
    customerView.setTextColor(Color.WHITE);
    customerView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
    customerView.setTypeface(Typeface.DEFAULT_BOLD);
    customerView.setMaxLines(1);
    customerView.setEllipsize(TextUtils.TruncateAt.END);
    customerView.setPadding(0, dp(4), 0, dp(1));
    rootCard.addView(customerView);

    addressView = new TextView(this);
    addressView.setTextColor(Color.parseColor("#94A3B8"));
    addressView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
    addressView.setMaxLines(2);
    addressView.setEllipsize(TextUtils.TruncateAt.END);
    addressView.setPadding(0, 0, 0, dp(8));
    rootCard.addView(addressView);

    LinearLayout btnRow = new LinearLayout(this);
    btnRow.setOrientation(LinearLayout.HORIZONTAL);
    btnRow.setGravity(Gravity.CENTER_VERTICAL);

    arrivedBtn = new TextView(this);
    arrivedBtn.setTextColor(Color.WHITE);
    arrivedBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
    arrivedBtn.setTypeface(Typeface.DEFAULT_BOLD);
    arrivedBtn.setGravity(Gravity.CENTER);
    arrivedBtn.setPadding(dp(8), dp(7), dp(8), dp(7));
    arrivedBtn.setOnClickListener(v -> {
      if (!arrivedState) {
        markArrivedOnServer();
      } else {
        openPartnerApp();
      }
    });
    LinearLayout.LayoutParams arrivedLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.3f);
    arrivedLp.setMarginEnd(dp(6));
    btnRow.addView(arrivedBtn, arrivedLp);

    TextView openBtn = new TextView(this);
    openBtn.setText("App ↗");
    openBtn.setTextColor(Color.parseColor("#0F172A"));
    openBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
    openBtn.setTypeface(Typeface.DEFAULT_BOLD);
    openBtn.setGravity(Gravity.CENTER);
    openBtn.setPadding(dp(8), dp(7), dp(8), dp(7));
    GradientDrawable openBg = new GradientDrawable();
    openBg.setColor(Color.parseColor("#FFB703"));
    openBg.setCornerRadius(dp(8));
    openBtn.setBackground(openBg);
    openBtn.setOnClickListener(v -> openPartnerApp());
    LinearLayout.LayoutParams openLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 0.8f);
    btnRow.addView(openBtn, openLp);

    rootCard.addView(btnRow);

    // Enable smooth drag anywhere on the card
    rootCard.setOnTouchListener(new View.OnTouchListener() {
      private int initialX;
      private int initialY;
      private float initialTouchX;
      private float initialTouchY;
      private boolean moved;

      @Override
      public boolean onTouch(View v, MotionEvent event) {
        switch (event.getAction()) {
          case MotionEvent.ACTION_DOWN:
            initialX = layoutParams.x;
            initialY = layoutParams.y;
            initialTouchX = event.getRawX();
            initialTouchY = event.getRawY();
            moved = false;
            return true;
          case MotionEvent.ACTION_MOVE:
            int dx = (int) (initialTouchX - event.getRawX());
            int dy = (int) (event.getRawY() - initialTouchY);
            if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
              moved = true;
              layoutParams.x = initialX + dx;
              layoutParams.y = initialY + dy;
              if (windowManager != null && rootCard != null) {
                windowManager.updateViewLayout(rootCard, layoutParams);
              }
            }
            return true;
          case MotionEvent.ACTION_UP:
            if (!moved) {
              openPartnerApp();
            }
            return true;
        }
        return false;
      }
    });

    try {
      windowManager.addView(rootCard, layoutParams);
    } catch (Exception e) {
      rootCard = null;
    }
  }

  private void openPartnerApp() {
    try {
      Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
      if (launch != null) {
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(launch);
      }
    } catch (Exception ignored) {}
  }

  private void markArrivedOnServer() {
    if (targetOrderId == null || targetOrderId.isEmpty()) {
      openPartnerApp();
      return;
    }
    arrivedState = true;
    updateArrivedButtonUi();
    new Thread(() -> {
      try {
        String cleanBase = apiBaseUrl.endsWith("/") ? apiBaseUrl.substring(0, apiBaseUrl.length() - 1) : apiBaseUrl;
        URL url = new URL(cleanBase + "/orders/" + targetOrderId + "/status");
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setRequestMethod("PUT");
        conn.setRequestProperty("Content-Type", "application/json");
        if (authToken != null && !authToken.isEmpty()) {
          conn.setRequestProperty("Authorization", "Bearer " + authToken);
        }
        conn.setDoOutput(true);
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(8000);
        String body = "{\\"status\\":\\"arrived\\",\\"notes\\":\\"Rider arrived at customer delivery location (PiP overlay).\\"}";
        try (OutputStream os = conn.getOutputStream()) {
          os.write(body.getBytes(StandardCharsets.UTF_8));
        }
        int code = conn.getResponseCode();
        conn.disconnect();
        if (code >= 200 && code < 300) {
          mainHandler.post(this::updateArrivedButtonUi);
        }
      } catch (Exception ignored) {}
    }).start();
  }

  @Override
  public void onDestroy() {
    super.onDestroy();
    if (windowManager != null && rootCard != null) {
      try {
        windowManager.removeView(rootCard);
      } catch (Exception ignored) {}
      rootCard = null;
    }
  }
}
`;

function withFloatingOverlay(config) {
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults;
    const mainApp = manifest.manifest.application?.[0];
    if (mainApp) {
      mainApp.service = mainApp.service || [];
      const hasSvc = mainApp.service.some(
        (s) => s.$?.['android:name'] === SERVICE_CLASS
      );
      if (!hasSvc) {
        mainApp.service.push({
          $: {
            'android:name': SERVICE_CLASS,
            'android:enabled': 'true',
            'android:exported': 'false',
          },
        });
      }
    }

    manifest.manifest['uses-permission'] = manifest.manifest['uses-permission'] || [];
    const hasPerm = manifest.manifest['uses-permission'].some(
      (p) => p.$?.['android:name'] === 'android.permission.SYSTEM_ALERT_WINDOW'
    );
    if (!hasPerm) {
      manifest.manifest['uses-permission'].push({
        $: { 'android:name': 'android.permission.SYSTEM_ALERT_WINDOW' },
      });
    }
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const targetDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ...OVERLAY_SUBPKG.split('.')
      );
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'FloatingOverlayModule.java'), MODULE_JAVA, 'utf8');
      fs.writeFileSync(path.join(targetDir, 'FloatingOverlayPackage.java'), PACKAGE_JAVA, 'utf8');
      fs.writeFileSync(path.join(targetDir, 'FloatingOverlayService.java'), SERVICE_JAVA, 'utf8');
      return cfg;
    },
  ]);

  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    const importLine = `import ${OVERLAY_SUBPKG}.FloatingOverlayPackage`;

    if (cfg.modResults.language === 'kt') {
      if (!contents.includes(importLine)) {
        contents = contents.replace(
          /^package\s+[^\r\n]+/m,
          (match) => `${match}\n\n${importLine}`
        );
      }
      if (!contents.includes('FloatingOverlayPackage()')) {
        contents = contents.replace(
          /(PackageList\(this\)\.packages\.apply\s*\{)/,
          `$1\n              add(FloatingOverlayPackage())`
        );
      }
    } else {
      const javaImport = `${importLine};`;
      if (!contents.includes(javaImport)) {
        contents = contents.replace(
          /^package\s+[^\r\n]+;/m,
          (match) => `${match}\n\n${javaImport}`
        );
      }
      if (!contents.includes('new FloatingOverlayPackage()')) {
        contents = contents.replace(
          /(List<ReactPackage>\s+packages\s*=\s*new PackageList\(this\)\.getPackages\(\);)/,
          `$1\n      packages.add(new FloatingOverlayPackage());`
        );
      }
    }

    cfg.modResults.contents = contents;
    return cfg;
  });

  return config;
}

module.exports = withFloatingOverlay;
