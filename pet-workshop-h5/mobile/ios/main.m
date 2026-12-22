#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

@interface GameController : UIViewController <WKNavigationDelegate>
@property(nonatomic, strong) NSURL *entry;
@end

@implementation GameController
- (void)viewDidLoad {
    [super viewDidLoad];
    NSBundle *bundle = NSBundle.mainBundle;
    NSURL *config = [bundle URLForResource:@"origin" withExtension:@"txt"];
    NSString *origin = [NSString stringWithContentsOfURL:config
                                              encoding:NSUTF8StringEncoding
                                                 error:NULL];
    origin = [origin stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    WKWebView *game = [[WKWebView alloc] initWithFrame:self.view.bounds];
    game.navigationDelegate = self;
    game.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    game.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    game.scrollView.bounces = NO;
    [self.view addSubview:game];

    if (origin.length) {
        self.entry = [NSURL URLWithString:[origin stringByAppendingString:@"/"]];
        [game loadRequest:[NSURLRequest requestWithURL:self.entry]];
    } else {
        self.entry = [bundle URLForResource:@"index" withExtension:@"html"];
        [game loadFileURL:self.entry allowingReadAccessToURL:self.entry];
    }
}

- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action
    decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler {
    NSString *url = action.request.URL.absoluteString;
    NSString *entry = self.entry.absoluteString;
    BOOL allowed = [url isEqualToString:entry] || [url hasPrefix:[entry stringByAppendingString:@"#"]];
    decisionHandler(allowed ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}

- (void)webViewWebContentProcessDidTerminate:(WKWebView *)webView {
    [webView reload];
}
@end

@interface SceneDelegate : UIResponder <UIWindowSceneDelegate>
@property(nonatomic, strong) UIWindow *window;
@end

@implementation SceneDelegate
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session
      options:(UISceneConnectionOptions *)options {
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    self.window.rootViewController = [GameController new];
    [self.window makeKeyAndVisible];
}
@end

@interface AppDelegate : UIResponder <UIApplicationDelegate>
@end

@implementation AppDelegate
- (UISceneConfiguration *)application:(UIApplication *)application
    configurationForConnectingSceneSession:(UISceneSession *)session
    options:(UISceneConnectionOptions *)options {
    UISceneConfiguration *config = [UISceneConfiguration configurationWithName:@"Game"
                                                                 sessionRole:session.role];
    config.delegateClass = SceneDelegate.class;
    return config;
}
@end

int main(int argc, char *argv[]) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, nil, NSStringFromClass(AppDelegate.class));
    }
}
