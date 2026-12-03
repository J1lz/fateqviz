# Fateqviz R8 / ProGuard rules
# Preserve runtime annotations and reflection metadata required by Capacitor.
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Preserve Capacitor annotation interfaces so R8 full mode never strips them.
-keep @interface com.getcapacitor.annotation.** { *; }
-keep @interface com.getcapacitor.PluginMethod { *; }

# Preserve all Capacitor plugins, constructors, @PluginMethod methods,
# and @ActivityCallback / @PermissionCallback methods (including private callbacks).
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    public <init>();
    @com.getcapacitor.PluginMethod <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.Permission <methods>;
}

-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
}

# Explicitly preserve Fateqviz native entry points and plugin class/members.
-keep class com.fateqviz.app.MainActivity {
    public <init>();
    *;
}

-keep class com.fateqviz.app.FateqvizPlugin {
    public <init>();
    *;
}

-keepclassmembers class com.fateqviz.app.FateqvizPlugin {
    @com.getcapacitor.PluginMethod public <methods>;
    @com.getcapacitor.annotation.ActivityCallback private <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
}
