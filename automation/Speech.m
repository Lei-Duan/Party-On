#import <Foundation/Foundation.h>
#import <Speech/Speech.h>

// Only a user-selected excerpt is passed in. Never use the network fallback.
static void out(id value) {
    NSData *data=[NSJSONSerialization dataWithJSONObject:value options:0 error:NULL];
    if (data) fwrite(data.bytes,1,data.length,stdout);
}
static void fail(NSString *reason){out(@{@"error":reason});exit(1);}
int main(int argc,const char *argv[]) {
  @autoreleasepool {
    SFSpeechRecognizer *recognizer=[[SFSpeechRecognizer alloc] initWithLocale:[NSLocale localeWithLocaleIdentifier:@"zh-CN"]];
    if(argc==2 && strcmp(argv[1],"--check")==0){
        out(@{@"available":@(recognizer.supportsOnDeviceRecognition),@"permission":@([SFSpeechRecognizer authorizationStatus])});return 0;
    }
    if(argc!=2 || !recognizer.supportsOnDeviceRecognition)fail(@"本机暂不支持离线中文识别");
    NSString *file=[NSString stringWithUTF8String:argv[1]];
    if(![[NSFileManager defaultManager] isReadableFileAtPath:file]||![file.pathExtension isEqualToString:@"m4a"])fail(@"找不到本机选段");
    __block BOOL authorized=NO, finished=NO;
    [SFSpeechRecognizer requestAuthorization:^(SFSpeechRecognizerAuthorizationStatus auth){
      dispatch_async(dispatch_get_main_queue(),^{authorized=auth==SFSpeechRecognizerAuthorizationStatusAuthorized;finished=YES;});
    }];
    NSDate *limit=[NSDate dateWithTimeIntervalSinceNow:150];
    while(!finished&&limit.timeIntervalSinceNow>0)[[NSRunLoop mainRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:.1]];
    if(!authorized)fail(@"本机语音识别未获准，已跳过缺词歌曲");
    SFSpeechURLRecognitionRequest *request=[[SFSpeechURLRecognitionRequest alloc] initWithURL:[NSURL fileURLWithPath:file]];
    request.requiresOnDeviceRecognition=YES;
    request.shouldReportPartialResults=NO;
    request.taskHint=SFSpeechRecognitionTaskHintDictation;
    __block NSArray *rows=nil;
    finished=NO;
    SFSpeechRecognitionTask *task=[recognizer recognitionTaskWithRequest:request resultHandler:^(SFSpeechRecognitionResult *result,NSError *error){
        if(!result.isFinal&&!error)return;
        if(result.isFinal){
          NSMutableArray *list=[NSMutableArray array];
          for(SFTranscriptionSegment *s in result.bestTranscription.segments){
            [list addObject:@{@"time":@(s.timestamp),@"duration":@(s.duration),@"confidence":@(s.confidence),@"content":s.substring}];
          }
          rows=list;
        }
        finished=YES;
    }];
    limit=[NSDate dateWithTimeIntervalSinceNow:95];
    while(!finished&&limit.timeIntervalSinceNow>0)[[NSRunLoop mainRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:.1]];
    [task cancel];
    if(!rows.count)fail(@"本机未能识别可用唱词");
    out(rows);
  }
  return 0;
}
